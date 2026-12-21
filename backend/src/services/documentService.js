const pool = require("../config/db");

const getProjectDocuments = async (projectId, ownerUserId) => {
  const projectResult = await pool.query(
    `
    SELECT
      id,
      project_name
    FROM projects
    WHERE id = $1
      AND owner_user_id = $2
    `,
    [projectId, ownerUserId]
  );

  if (projectResult.rows.length === 0) {
    return null;
  }

  
const documentsResult = await pool.query(
  `
  SELECT
    pd.id,
    pd.application_id,
    pd.project_id,
    pd.uploaded_by,
    pd.document_type,
    pd.document_name,
    pd.file_name,
    pd.file_url,
    pd.file_size,
    pd.mime_type,
    pd.uploaded_at,
    pd.expiry_date,
    COALESCE(
      adr.status,
      pd.verification_status
    ) AS verification_status,
    pd.version,
    pd.is_active
  FROM project_documents pd
  LEFT JOIN application_document_reviews adr
    ON adr.project_document_id = pd.id
    AND adr.application_id = pd.application_id
  WHERE pd.application_id = $1
    AND pd.is_active = true
  ORDER BY pd.uploaded_at DESC, pd.id DESC
  `,
  [applicationId]
);


  return {
    project: projectResult.rows[0],
    documents: documentsResult.rows,
  };
};


const getApplicationDocuments = async (applicationId, ownerUserId) => {
  const applicationResult = await pool.query(
    `
    SELECT
      a.id AS application_id,
      a.application_number,
      a.status,
      pa.project_id,
      p.project_name
    FROM applications a
    JOIN project_approvals pa
      ON pa.id = a.project_approval_id
    JOIN projects p
      ON p.id = pa.project_id
    WHERE a.id = $1
      AND p.owner_user_id = $2
    `,
    [applicationId, ownerUserId]
  );

  if (applicationResult.rows.length === 0) {
    return null;
  }

  
const documentsResult = await pool.query(
  `
  SELECT
    pd.id,
    pd.application_id,
    pd.project_id,
    pd.uploaded_by,
    pd.document_type,
    pd.document_name,
    pd.file_name,
    pd.file_url,
    pd.file_size,
    pd.mime_type,
    pd.uploaded_at,
    pd.expiry_date,
    COALESCE(
      adr.status,
      pd.verification_status
    ) AS verification_status,
    pd.version,
    pd.is_active
  FROM project_documents pd
  LEFT JOIN application_document_reviews adr
    ON adr.project_document_id = pd.id
    AND adr.application_id = pd.application_id
  WHERE pd.application_id = $1
    AND pd.is_active = true
  ORDER BY pd.uploaded_at DESC, pd.id DESC
  `,
  [applicationId]
);


  return {
    application: applicationResult.rows[0],
    documents: documentsResult.rows,
  };
};


module.exports = {
  getProjectDocuments,
  getApplicationDocuments,
};