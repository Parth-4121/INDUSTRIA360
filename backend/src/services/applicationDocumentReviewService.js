
const pool = require("../config/db");
const { createNotification } = require("./notificationService");
const { createAuditLog } = require("./auditLogService");

// =====================================================
// 1. VERIFY OFFICER AND APPLICATION ASSIGNMENT
// =====================================================

const getAssignedApplicationContext = async (
  applicationId,
  officerUserId,
  allowedStatuses = ["UNDER_REVIEW"]
) => {
  const result = await pool.query(
    `
    SELECT
      a.id AS application_id,
      a.application_number,
      a.status AS application_status,
      a.assigned_officer_id,
      a.submitted_by,

      p.id AS project_id,
      p.project_name,

      at.id AS approval_type_id,
      at.name AS approval_name,
      at.department_id,

      officer.id AS officer_id,
      officer.is_active AS officer_is_active,
      officer.department_id AS officer_department_id,
      r.name AS officer_role

    FROM applications a

    JOIN project_approvals pa
      ON a.project_approval_id = pa.id

    JOIN projects p
      ON pa.project_id = p.id

    JOIN approval_types at
      ON pa.approval_type_id = at.id

    JOIN users officer
      ON officer.id = $2

    JOIN roles r
      ON officer.role_id = r.id

    WHERE a.id = $1
    `,
    [applicationId, officerUserId]
  );

  if (result.rows.length === 0) {
    return {
      error: "APPLICATION_NOT_FOUND",
    };
  }

  const application = result.rows[0];

  if (
    application.officer_role !== "OFFICER" ||
    !application.officer_is_active
  ) {
    return {
      error: "OFFICER_NOT_FOUND",
    };
  }

  if (
    application.officer_department_id !==
    application.department_id
  ) {
    return {
      error: "DEPARTMENT_MISMATCH",
    };
  }

  if (
    Number(application.assigned_officer_id) !==
    Number(officerUserId)
  ) {
    return {
      error: "NOT_ASSIGNED_TO_OFFICER",
    };
  }

  if (!allowedStatuses.includes(application.application_status)) {
  return {
    error: "INVALID_APPLICATION_STATUS",
  };
}

  return {
    application,
  };
};

// =====================================================
// 2. GET DOCUMENTS REQUIRED FOR AN APPLICATION
// =====================================================

const getApplicationDocuments = async (
  applicationId,
  officerUserId
) => {
  const contextResult = await getAssignedApplicationContext(
  applicationId,
  officerUserId,
  ["UNDER_REVIEW", "APPROVED", "REJECTED"]
);

  if (contextResult.error) {
    return contextResult;
  }

  const application = contextResult.application;

  const documentsResult = await pool.query(
    `
    SELECT
      rd.id AS required_document_id,
      rd.document_name AS required_document_name,
      rd.document_code,
      rd.description,
      rd.is_mandatory,

      pd.id AS project_document_id,
      pd.document_name,
      pd.document_type,
      pd.file_name,
      pd.file_url,
      pd.file_size,
      pd.mime_type,
      pd.uploaded_at,
      pd.version,
      pd.verification_status,
      pd.is_active,

      adr.id AS review_id,
      adr.status AS review_status,
      adr.remarks AS review_remarks,
      adr.reviewed_at

    FROM required_documents rd

    LEFT JOIN project_documents pd
  ON pd.application_id = $2
  AND pd.project_id = $1
  AND pd.document_type = rd.document_code
  AND pd.document_name = rd.document_name
  AND pd.is_active = true

    LEFT JOIN application_document_reviews adr
      ON adr.application_id = $2
      AND adr.project_document_id = pd.id

    WHERE rd.approval_type_id = $3
      AND rd.is_active = true

    ORDER BY rd.id, pd.version DESC
    `,
    [
      application.project_id,
      applicationId,
      application.approval_type_id,
    ]
  );

  const historyResult = await pool.query(
    `
    SELECT
      adr.id AS review_id,
      adr.application_id,
      adr.project_document_id,
      adr.officer_user_id,
      adr.status,
      adr.remarks,
      adr.reviewed_at,
      adr.created_at,

      pd.document_name,
      pd.document_type,
      pd.file_name,
      pd.version,
      pd.file_url

    FROM application_document_reviews adr

    JOIN project_documents pd
      ON adr.project_document_id = pd.id

    WHERE adr.application_id = $1

    ORDER BY adr.created_at DESC, adr.id DESC
    `,
    [applicationId]
  );

  return {
    application,
    documents: documentsResult.rows,
    reviewHistory: historyResult.rows,
  };
};

// =====================================================
// 3. REVIEW AN UPLOADED DOCUMENT
// =====================================================

const reviewApplicationDocument = async ({
  applicationId,
  projectDocumentId,
  officerUserId,
  decision,
  remarks,
  ipAddress = null,
}) => {
  if (!["ACCEPTED", "CORRECTION_REQUIRED"].includes(decision)) {
    return {
      error: "INVALID_DECISION",
    };
  }

  if (
    decision === "CORRECTION_REQUIRED" &&
    (!remarks || !remarks.trim())
  ) {
    return {
      error: "CORRECTION_REASON_REQUIRED",
    };
  }

  const contextResult = await getAssignedApplicationContext(
    applicationId,
    officerUserId
  );

  if (contextResult.error) {
    return contextResult;
  }

  const application = contextResult.application;

  const documentResult = await pool.query(
    `
    SELECT
      pd.id,
      pd.project_id,
      pd.document_name,
      pd.document_type,
      pd.version,
      pd.uploaded_by,
      pd.is_active

    FROM project_documents pd

    JOIN required_documents rd
      ON rd.document_code = pd.document_type
      AND rd.document_name = pd.document_name

    WHERE pd.id = $1
  AND pd.application_id = $4
  AND pd.project_id = $2
  AND rd.approval_type_id = $3
  AND rd.is_active = true
  AND pd.is_active = true
    `,
    [
  projectDocumentId,
  application.project_id,
  application.approval_type_id,
  applicationId,
]
  );

  if (documentResult.rows.length === 0) {
    return {
      error: "DOCUMENT_NOT_FOUND_OR_NOT_REQUIRED",
    };
  }

  const document = documentResult.rows[0];

  const client = await pool.connect();

  let review;

  try {
    await client.query("BEGIN");

    const reviewResult = await client.query(
      `
      INSERT INTO application_document_reviews (
        application_id,
        project_document_id,
        officer_user_id,
        status,
        remarks,
        reviewed_at,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP,
              CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)

      ON CONFLICT (application_id, project_document_id)

      DO UPDATE SET
        officer_user_id = EXCLUDED.officer_user_id,
        status = EXCLUDED.status,
        remarks = EXCLUDED.remarks,
        reviewed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP

      RETURNING *
      `,
      [
        applicationId,
        projectDocumentId,
        officerUserId,
        decision,
        remarks ? remarks.trim() : null,
      ]
    );

    review = reviewResult.rows[0];

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  // ===================================================
  // 4. NOTIFY ENTREPRENEUR WHEN CORRECTION IS REQUIRED
  // ===================================================

  if (decision === "CORRECTION_REQUIRED") {
    await createNotification({
      userId: application.submitted_by,
      type: "DOCUMENT_CORRECTION_REQUIRED",
      title: "Document Correction Required",
      message:
        `The officer has requested a correction for ` +
        `"${document.document_name}" (Version ${document.version}) ` +
        `in application ${application.application_number}. ` +
        `Reason: ${remarks.trim()}`,

      relatedEntityType: "APPLICATION_DOCUMENT_REVIEW",
      relatedEntityId: review.id,

      channels: {
        inApp: true,
        email: false,
      },
    });
  }

  // ===================================================
  // 5. RECORD AUDIT LOG
  // ===================================================

  try {
    await createAuditLog({
      userId: officerUserId,
      action:
        decision === "ACCEPTED"
          ? "ACCEPT_APPLICATION_DOCUMENT"
          : "REQUEST_DOCUMENT_CORRECTION",

      entityType: "APPLICATION_DOCUMENT_REVIEW",
      entityId: review.id,

      oldValue: null,

      newValue: {
        applicationId,
        projectDocumentId,
        documentName: document.document_name,
        documentVersion: document.version,
        decision,
        remarks: remarks ? remarks.trim() : null,
      },

      ipAddress,
    });
  } catch (auditError) {
    console.error(
      "Document review audit log error:",
      auditError
    );
  }

  return {
    review,
  };
};

module.exports = {
  getApplicationDocuments,
  reviewApplicationDocument,
};
