const path = require("path");

const pool = require("../config/db");
const { createAuditLog } = require("../services/auditLogService");

const {
  getProjectDocuments,
  getApplicationDocuments,
} = require("../services/documentService");

const getDocumentsForProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const ownerUserId = req.user.userId;

    const result = await getProjectDocuments(
      projectId,
      ownerUserId
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Project documents retrieved successfully",
      project: result.project,
      documents: result.documents,
    });
  } catch (error) {
    console.error("GET PROJECT DOCUMENTS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve project documents",
    });
  }
};


const getApplicationDocumentRequirements = async (req, res) => {
  try {
    const applicationId = Number(req.params.applicationId);
    const ownerUserId = req.user.userId;

    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID",
      });
    }

    const applicationResult = await pool.query(
      `
      SELECT
        a.id AS application_id,
        a.application_number,
        a.status,
        pa.project_id,
        pa.approval_type_id,
        p.project_name,
        at.name AS approval_name

      FROM applications a

      JOIN project_approvals pa
        ON pa.id = a.project_approval_id

      JOIN projects p
        ON p.id = pa.project_id

      JOIN approval_types at
        ON at.id = pa.approval_type_id

      WHERE a.id = $1
        AND p.owner_user_id = $2
      `,
      [applicationId, ownerUserId]
    );

    if (applicationResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Application not found or access denied",
      });
    }

    const application = applicationResult.rows[0];

    const requirementsResult = await pool.query(
      `
      SELECT
        rd.id AS required_document_id,
        rd.document_name,
        rd.document_code,
        rd.description,
        rd.is_mandatory,
        rd.allowed_file_types,
        rd.max_file_size_mb,
        rd.validity_required,

        pd.id AS project_document_id,
        pd.file_name,
        pd.file_url,
        pd.version,
        pd.uploaded_at,
        pd.verification_status,

        adr.status AS review_status,
        adr.remarks AS review_remarks

      FROM required_documents rd

      LEFT JOIN project_documents pd
        ON pd.application_id = $1
        AND pd.document_type = rd.document_code
        AND pd.document_name = rd.document_name
        AND pd.is_active = true

      LEFT JOIN application_document_reviews adr
        ON adr.application_id = $1
        AND adr.project_document_id = pd.id

      WHERE rd.approval_type_id = $2
        AND rd.is_active = true

      ORDER BY rd.id
      `,
      [applicationId, application.approval_type_id]
    );

    return res.status(200).json({
      success: true,
      message: "Application document requirements retrieved successfully",
      application,
      requirements: requirementsResult.rows,
    });

  } catch (error) {
    console.error(
      "GET APPLICATION DOCUMENT REQUIREMENTS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve application document requirements",
    });
  }
};

const getDocumentsForApplication = async (req, res) => {
  try {
    const applicationId = Number(req.params.applicationId);
    const ownerUserId = req.user.userId;

    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID",
      });
    }

    const result = await getApplicationDocuments(
      applicationId,
      ownerUserId
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Application not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Application documents retrieved successfully",
      application: result.application,
      documents: result.documents,
    });

  } catch (error) {
    console.error("GET APPLICATION DOCUMENTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve application documents",
    });
  }
};


const uploadProjectDocument = async (req, res) => {
  let client;

  try {
    const projectId = Number(req.params.projectId);
    const ownerUserId = req.user.userId;
    const applicationId = Number(req.body.applicationId);

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Document file is required",
      });
    }

    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid application ID is required",
      });
    }

    const {
      documentType,
      documentName,
      expiryDate,
    } = req.body;

    if (!documentType || !documentName) {
      return res.status(400).json({
        success: false,
        message: "Document type and document name are required",
      });
    }

    // 1. Verify application ownership and project relationship.

    const applicationResult = await pool.query(
      `
      SELECT
        a.id,
        a.status,
        a.assigned_officer_id,
        pa.project_id,
        pa.approval_type_id

      FROM applications a

      JOIN project_approvals pa
        ON pa.id = a.project_approval_id

      JOIN projects p
        ON p.id = pa.project_id

      WHERE a.id = $1
        AND pa.project_id = $2
        AND p.owner_user_id = $3
      `,
      [applicationId, projectId, ownerUserId]
    );

    if (applicationResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Application not found or access denied",
      });
    }

    const application = applicationResult.rows[0];

    // 2. Allow initial uploads only for DRAFT applications.
    // UNDER_REVIEW applications require a correction request.

    if (
      application.status !== "DRAFT" &&
      application.status !== "UNDER_REVIEW"
    ) {
      return res.status(400).json({
        success: false,
        message: "Documents cannot be uploaded at this application stage.",
      });
    }

    if (
      application.status === "UNDER_REVIEW" &&
      !application.assigned_officer_id
    ) {
      return res.status(400).json({
        success: false,
        message: "No officer is assigned to this application.",
      });
    }

    // 3. Validate document against this application's approval type.

    const requirementResult = await pool.query(
      `
      SELECT
        document_code,
        document_name,
        allowed_file_types,
        max_file_size_mb

      FROM required_documents

      WHERE approval_type_id = $1
        AND document_code = $2
        AND document_name = $3
        AND is_active = true

      LIMIT 1
      `,
      [
        application.approval_type_id,
        documentType,
        documentName,
      ]
    );

    if (requirementResult.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "This document is not required for the selected application.",
      });
    }

    const requirement = requirementResult.rows[0];

    // 4. Check whether an officer has requested correction.

    if (application.status === "UNDER_REVIEW") {
      const correctionResult = await pool.query(
        `
        SELECT adr.id

        FROM application_document_reviews adr

        JOIN project_documents pd
          ON pd.id = adr.project_document_id

        WHERE adr.application_id = $1
          AND pd.application_id = $1
          AND pd.document_type = $2
          AND pd.document_name = $3
          AND pd.is_active = true
          AND adr.status = 'CORRECTION_REQUIRED'

        LIMIT 1
        `,
        [applicationId, documentType, documentName]
      );

      if (correctionResult.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No pending correction request exists for this document and application.",
        });
      }
    }

    // 5. Validate uploaded file extension and size.

    const allowedFileTypes = requirement.allowed_file_types || [];
    const maxFileSizeMb = requirement.max_file_size_mb;

    const uploadedExtension = req.file.originalname
      .split(".")
      .pop()
      .toLowerCase();

    if (
      allowedFileTypes.length > 0 &&
      !allowedFileTypes
        .map((type) => type.toLowerCase().replace(/^\./, ""))
        .includes(uploadedExtension)
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid file type. Allowed types: ${allowedFileTypes.join(", ")}`,
      });
    }

    if (
      maxFileSizeMb !== null &&
      maxFileSizeMb !== undefined &&
      req.file.size > Number(maxFileSizeMb) * 1024 * 1024
    ) {
      return res.status(400).json({
        success: false,
        message: `File size exceeds the maximum allowed size of ${maxFileSizeMb} MB`,
      });
    }

    // 6. Save the document and its version transactionally.

    client = await pool.connect();

    await client.query("BEGIN");

    const versionResult = await client.query(
      `
      SELECT
        COALESCE(MAX(version), 0) AS latest_version

      FROM project_documents

      WHERE application_id = $1
        AND document_type = $2
        AND document_name = $3
      `,
      [applicationId, documentType, documentName]
    );

    const newVersion =
      Number(versionResult.rows[0].latest_version) + 1;

    // Deactivate only the previous version belonging
    // to this application and required document.

    await client.query(
      `
      UPDATE project_documents

      SET is_active = false

      WHERE application_id = $1
        AND document_type = $2
        AND document_name = $3
        AND is_active = true
      `,
      [applicationId, documentType, documentName]
    );

    const fileUrl = `/uploads/${req.file.filename}`;

    const documentResult = await client.query(
      `
      INSERT INTO project_documents
      (
        application_id,
        project_id,
        uploaded_by,
        document_type,
        document_name,
        file_name,
        file_url,
        file_size,
        mime_type,
        expiry_date,
        verification_status,
        version,
        is_active
      )

      VALUES
      (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, 'PENDING', $11, true
      )

      RETURNING *
      `,
      [
        applicationId,
        projectId,
        ownerUserId,
        documentType,
        documentName,
        req.file.originalname,
        fileUrl,
        req.file.size,
        req.file.mimetype,
        expiryDate || null,
        newVersion,
      ]
    );

    // 7. Create a pending officer review for correction uploads.

    if (application.status === "UNDER_REVIEW") {
      await client.query(
        `
        INSERT INTO application_document_reviews
        (
          application_id,
          project_document_id,
          officer_user_id,
          status,
          remarks,
          reviewed_at
        )

        VALUES ($1, $2, $3, 'PENDING', NULL, NULL)
        `,
        [
          applicationId,
          documentResult.rows[0].id,
          application.assigned_officer_id,
        ]
      );
    }

    await client.query("COMMIT");

    client.release();
    client = null;

    // 8. Record the upload in the audit log.

    await createAuditLog({
      userId: ownerUserId,
      action: "UPLOAD_DOCUMENT",
      entityType: "PROJECT_DOCUMENT",
      entityId: documentResult.rows[0].id,
      oldValue: null,
      newValue: {
        applicationId,
        projectId,
        documentType,
        documentName,
        version: newVersion,
        verificationStatus: "PENDING",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Application document uploaded successfully",
      document: documentResult.rows[0],
    });

  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
      client.release();
    }

    console.error("UPLOAD PROJECT DOCUMENT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload application document",
    });
  }
};


module.exports = {
  getDocumentsForProject,
  getApplicationDocumentRequirements,
  getDocumentsForApplication,
  uploadProjectDocument,
};