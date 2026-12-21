import { useEffect, useState } from "react";
import axios from "axios";

const Documents = () => {
  
  

  const [documents, setDocuments] = useState([]);
  
  const [precheckResults, setPrecheckResults] = useState({});

const [applications, setApplications] = useState([]);
const [selectedApplicationId, setSelectedApplicationId] = useState("");
const [selectedApplication, setSelectedApplication] = useState(null);
const [requirements, setRequirements] = useState([]);
const [correctionRequests, setCorrectionRequests] = useState([]);
const [selectedCorrection, setSelectedCorrection] = useState(null);
const [loadingRequirements, setLoadingRequirements] = useState(false);

  const [documentType, setDocumentType] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  const [loadingApplications, setLoadingApplications] = useState(true);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const token = localStorage.getItem("udyogsetu_token");

  useEffect(() => {
    
     fetchApplications();
  }, []);

  const fetchProjects = async () => {
    try {
      setLoadingProjects(true);
      setError("");

      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/projects`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setProjects(response.data.projects || []);
    } catch (error) {
      console.error("FETCH PROJECTS ERROR:", error);

      setError(
        error.response?.data?.message ||
          "Failed to load industrial projects."
      );
    } finally {
      setLoadingProjects(false);
    }
  };

    const fetchApplications = async () => {
  try {
    setLoadingApplications(true);

    const response = await axios.get(
      `${import.meta.env.VITE_API_URL}/applications`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setApplications(response.data.applications || []);
    console.log("APPLICATIONS LOADED:", response.data.applications);
  } catch (error) {
    console.error("FETCH APPLICATIONS ERROR:", error);

    setError(
      error.response?.data?.message ||
        "Failed to load applications."
    );
  } finally {
    setLoadingApplications(false);
  }
};

  const fetchApplicationRequirements = async (applicationId) => {
  try {
    setLoadingRequirements(true);
    setError("");
    setSuccess("");

    const response = await axios.get(
      `${import.meta.env.VITE_API_URL}/documents/application/${applicationId}/requirements`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setSelectedApplication(response.data.application);
    setRequirements(response.data.requirements || []);

  } catch (error) {
    console.error("FETCH APPLICATION REQUIREMENTS ERROR:", error);

    setError(
      error.response?.data?.message ||
        "Failed to load application document requirements."
    );

    setSelectedApplication(null);
    setRequirements([]);
  } finally {
    setLoadingRequirements(false);
  }
};

const handleApplicationChange = async (event) => {
  const applicationId = event.target.value;

  setSelectedApplicationId(applicationId);
  setSelectedApplication(null);
  setRequirements([]);
  setDocuments([]);
  setCorrectionRequests([]);
  setSelectedCorrection(null);
  setSelectedFile(null);
  setDocumentType("");
  setDocumentName("");
  setExpiryDate("");
  setSuccess("");
  setError("");

  if (applicationId) {
    await fetchApplicationRequirements(applicationId);

    await fetchApplicationDocuments(applicationId);

    const requests = await fetchCorrectionRequests(applicationId);
    setCorrectionRequests(requests);
  }
};

      const fetchCorrectionRequests = async (applicationId) => {
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/applications/${applicationId}/document-corrections`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      return response.data.correctionRequests || [];
    } catch (error) {
      console.error("FETCH CORRECTION REQUESTS ERROR:", error);
      return [];
    }
  };
      

  const fetchApplicationDocuments = async (applicationId) => {
  try {
    setLoadingDocuments(true);
    setError("");

    const response = await axios.get(
      `${import.meta.env.VITE_API_URL}/documents/application/${applicationId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const fetchedDocuments = response.data.documents || [];

    setDocuments(fetchedDocuments);

    for (const document of fetchedDocuments) {
      try {
        await fetchPrecheckResult(document.id);
      } catch (error) {
        console.error(
          `PRECHECK LOAD ERROR FOR DOCUMENT ${document.id}:`,
          error
        );
      }
    }

  } catch (error) {
    console.error("FETCH APPLICATION DOCUMENTS ERROR:", error);

    setError(
      error.response?.data?.message ||
        "Failed to retrieve application documents."
    );

    setDocuments([]);
  } finally {
    setLoadingDocuments(false);
  }
};

    const fetchPrecheckResult = async (documentId) => {
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/document-prechecks/${documentId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setPrecheckResults((previous) => ({
        ...previous,
        [documentId]: response.data.precheck,
      }));
    } catch (error) {
      console.error(
        `FETCH PRECHECK ERROR FOR DOCUMENT ${documentId}:`,
        error
      );
    }
  };

    

  
const handleUpload = async (event) => {
  event.preventDefault();

  if (!selectedApplicationId || !selectedApplication) {
    setError("Please select an application.");
    return;
  }

  if (!documentType || !documentName) {
    setError("Please select a required document.");
    return;
  }

  if (!selectedFile) {
    setError("Please select a document file.");
    return;
  }

  try {
    setUploading(true);
    setError("");
    setSuccess("");

    const formData = new FormData();

    formData.append("applicationId", selectedApplicationId);
    formData.append("documentType", documentType);
    formData.append("documentName", documentName);
    formData.append("expiryDate", expiryDate);
    formData.append("document", selectedFile);

    const response = await axios.post(
      `${import.meta.env.VITE_API_URL}/documents/${selectedApplication.project_id}/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setSuccess(
      response.data.message ||
        "Application document uploaded successfully."
    );

    setDocumentType("");
    setDocumentName("");
    setExpiryDate("");
    setSelectedFile(null);
    setSelectedCorrection(null);

    const fileInput = document.getElementById("document-file");

    if (fileInput) {
      fileInput.value = "";
    }

    await fetchApplicationRequirements(selectedApplicationId);

await fetchApplicationDocuments(selectedApplicationId);

const requests = await fetchCorrectionRequests(selectedApplicationId);
setCorrectionRequests(requests);

  } catch (error) {
    console.error("UPLOAD DOCUMENT ERROR:", error);

    setError(
      error.response?.data?.message ||
        "Failed to upload application document."
    );
  } finally {
    setUploading(false);
  }
};


  const handlePrecheck = async (documentId) => {
  try {
    setError("");
    setSuccess("");

    const response = await axios.post(
      `${import.meta.env.VITE_API_URL}/document-prechecks/${documentId}`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    await fetchApplicationDocuments(selectedApplicationId);

    setSuccess(
      `Pre-check completed: ${response.data.precheck.overall_status}`
    );
  } catch (error) {
    console.error("PRECHECK ERROR:", error);

    setError(
      error.response?.data?.message ||
        "Failed to complete document pre-check."
    );
  }
};

  const formatFileSize = (bytes) => {
    if (!bytes || bytes <= 0) {
      return "0 KB";
    }

    const mb = bytes / (1024 * 1024);

    if (mb >= 1) {
      return `${mb.toFixed(2)} MB`;
    }

    return `${(bytes / 1024).toFixed(2)} KB`;
  };

  const formatDate = (date) => {
    if (!date) {
      return "—";
    }

    return new Date(date).toLocaleDateString();
  };

  return (
    <div className="project-page">
      <div className="project-page-header">
        <div>
          <h1>Document Vault</h1>
          <p>
            Upload and manage documents required for your
            industrial approval process.
          </p>
        </div>
      </div>

      {error && (
        <div className="project-error">
          {error}
        </div>
      )}

      {success && (
        <div className="project-success">
          {success}
        </div>
      )}

      <div className="project-form-card">
  <div className="project-section-header">
    <div>
      <h2>Select Application</h2>
      <p>
        Select an application to view and upload its required documents.
      </p>
    </div>
  </div>

  <div className="project-form-grid">
    <div className="project-field">
      <label>Select Application</label>

      {loadingApplications ? (
        <p>Loading applications...</p>
      ) : (
        <select
          value={selectedApplicationId}
          onChange={handleApplicationChange}
        >
          <option value="">
            Select an application
          </option>

          {applications.map((application) => (
            <option
              key={application.id}
              value={application.id}
            >
              {application.application_number} -{" "}
              {application.project_name} -{" "}
              {application.approval_name} (
              {application.status})
            </option>
          ))}
        </select>
      )}
    </div>
  </div>
</div>

{selectedApplicationId && (
  <div className="project-list-card">
    <div className="project-section-header">
      <div>
        <h2>Required Documents</h2>
        <p>
          Documents required for{" "}
          <strong>
            {selectedApplication?.approval_name}
          </strong>
        </p>
      </div>

      <span className="project-count">
        {requirements.length} document(s)
      </span>
    </div>

    {loadingRequirements ? (
      <div className="project-empty-state">
        <p>Loading required documents...</p>
      </div>
    ) : requirements.length === 0 ? (
      <div className="project-empty-state">
        <p>
          No document requirements are configured for this application.
        </p>
      </div>
    ) : (
      <div className="project-table-wrapper">
        <table className="project-table">
          <thead>
            <tr>
              <th>Document Name</th>
              <th>Requirement</th>
              <th>Allowed Formats</th>
              <th>Maximum Size</th>
              <th>Upload Status</th>
            </tr>
          </thead>

          <tbody>
            {requirements.map((document) => (
              <tr key={document.required_document_id}>
                <td>
                  <strong>{document.document_name}</strong>
                  <div>
                    <small>{document.description}</small>
                  </div>
                </td>

                <td>
                  {document.is_mandatory
                    ? "Mandatory"
                    : "Optional"}
                </td>

                <td>
                  {document.allowed_file_types?.join(", ") || "Any"}
                </td>

                <td>
                  {document.max_file_size_mb} MB
                </td>

                <td>
                  {document.project_document_id
                    ? `Uploaded (v${document.version})`
                    : "Not uploaded"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
)}

      {selectedApplicationId && correctionRequests.length > 0 && (
        <div className="project-list-card">
          <div className="project-section-header">
            <div>
              <h2>Document Correction Requests</h2>
              <p>
                Your officer has requested corrections to these documents.
              </p>
            </div>

            <span className="project-count">
              {correctionRequests.length} request(s)
            </span>
          </div>

          {correctionRequests.map((request) => (
            <div
              key={request.review_id}
              className="project-form-card"
            >
              <h3>{request.document_name}</h3>

              <p>Application: {request.application_number}</p>
              <p>Document Version: v{request.version}</p>
              <p><strong>Officer's Reason:</strong></p>
              <p>{request.remarks}</p>

              <button
                type="button"
                className="project-primary-button"
                onClick={() => {
  setSelectedCorrection(request);
  setDocumentType(request.document_type);
  setDocumentName(request.document_name);
  setSelectedFile(null);
  setExpiryDate("");
  setError("");
  setSuccess(`Selected ${request.document_name} for correction. Please upload the corrected file.`);

  document
    .getElementById("document-upload-section")
    ?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
}}
              >
                Correct This Document
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedApplicationId && (
        <>
          <div
  className="project-form-card"
  id="document-upload-section"
>
            <div className="project-section-header">
              <div>
                <h2>Upload Document</h2>
                <p>
                  Upload a document for{" "}
                  .<strong>{selectedApplication?.project_name}</strong>
                </p>
              </div>
            </div>

            <form onSubmit={handleUpload}>
              <div className="project-form-grid">
                <div className="project-field">
  <label>Select Required Document</label>

  <select
    value={documentType}
    onChange={(e) => {
      const selected = requirements.find(
        (item) => item.document_code === e.target.value
      );

      setDocumentType(selected?.document_code || "");
      setDocumentName(selected?.document_name || "");
    }}
    disabled={!!selectedCorrection}
  >
    <option value="">Select a document</option>

    {requirements.map((document) => (
      <option
        key={document.required_document_id}
        value={document.document_code}
      >
        {document.document_name}
        {document.is_mandatory ? " (Mandatory)" : " (Optional)"}
      </option>
    ))}
  </select>
</div>

                <div className="project-field">
                  <label>Expiry Date (Optional)</label>

                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) =>
                      setExpiryDate(e.target.value)
                    }
                  />
                </div>

                <div className="project-field">
                  <label>Select File</label>

                  <input
                    id="document-file"
                    type="file"
                    onChange={(e) =>
                      setSelectedFile(
                        e.target.files?.[0] || null
                      )
                    }
                  />
                </div>
              </div>

              <div className="project-form-actions">
                <button
                  type="submit"
                  className="project-primary-button"
                  disabled={uploading}
                >
                  {uploading
  ? "Uploading..."
  : selectedCorrection
    ? "Upload Corrected Document"
    : "Upload Document"}
                </button>
              </div>
            </form>
          </div>

          <div className="project-list-card">
            <div className="project-section-header">
              <div>
                <h2>Uploaded Documents</h2>
                <p>
                  Active documents stored for this project.
                </p>
              </div>

              <span className="project-count">
                {documents.length} document
                {documents.length !== 1 ? "s" : ""}
              </span>
            </div>

            {loadingDocuments ? (
              <div className="project-empty-state">
                <p>Loading documents...</p>
              </div>
            ) : documents.length === 0 ? (
              <div className="project-empty-state">
                <h3>No documents uploaded</h3>
                <p>
                  Upload the required project documents using
                  the form above.
                </p>
              </div>
            ) : (
              <div className="project-table-wrapper">
                <table className="project-table">
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Type</th>
                      <th>Version</th>
                      <th>Status</th>
                      <th>Size</th>
                      <th>Expiry</th>
                      <th>Pre-check</th>
                    </tr>
                  </thead>

                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.id}>
                        <td>
                          <strong>
                            {document.document_name}
                          </strong>

                          <div>
                            <small>
                              {document.file_name}
                            </small>
                          </div>
                        </td>

                        <td>
                          {document.document_type}
                        </td>

                        <td>
                          v{document.version}
                        </td>

                        <td>
                          <span className="project-status">
                            {document.verification_status}
                          </span>
                        </td>

                        <td>
                          {formatFileSize(
                            document.file_size
                          )}
                        </td>

                        <td>
  {formatDate(document.expiry_date)}
</td>

<td>
  {precheckResults[document.id] ? (
    <div>
      <strong>
        {precheckResults[document.id].overall_status}
      </strong>

      <br />

      <button
        type="button"
        className="project-secondary-button"
        onClick={() => handlePrecheck(document.id)}
      >
        Run Again
      </button>
    </div>
  ) : (
    <button
      type="button"
      className="project-secondary-button"
      onClick={() => handlePrecheck(document.id)}
    >
      Run Pre-check
    </button>
  )}
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Documents;
