
import { useEffect, useState } from "react";
import axios from "axios";

function Inspections() {
  const [inspections, setInspections] = useState([]);
  const [applications, setApplications] = useState([]);
  const [officer, setOfficer] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [reports, setReports] = useState({});
const [selectedInspectionId, setSelectedInspectionId] = useState(null);

const [reportForm, setReportForm] = useState({
  result: "PASSED",
  findings: "",
  issues: "",
  recommendation: "",
});

  const [form, setForm] = useState({
    applicationId: "",
    scheduledDate: "",
    location: "",
    remarks: "",
    conductedBy: "OFFICER",
    assignedWorkerName: "",
    assignedWorkerContact: "",
  });

  const token = localStorage.getItem("udyogsetu_token");
  const apiUrl = import.meta.env.VITE_API_URL;

  const headers = {
    Authorization: `Bearer ${token}`,
  };

  const loadInspections = async () => {
  const response = await axios.get(
    `${apiUrl}/inspections`,
    { headers }
  );

  const inspectionList = response.data.inspections || [];

  setInspections(inspectionList);

  const reportEntries = await Promise.all(
    inspectionList
      .filter((inspection) => inspection.status === "COMPLETED")
      .map(async (inspection) => {
        try {
          const reportResponse = await axios.get(
            `${apiUrl}/inspections/${inspection.id}/report`,
            { headers }
          );

          return [inspection.id, reportResponse.data.report || null];
        } catch (error) {
          console.error(
            `Failed to load report for inspection ${inspection.id}:`,
            error
          );

          return [inspection.id, null];
        }
      })
  );

  setReports(Object.fromEntries(reportEntries));
};

  const loadApplications = async () => {
    const response = await axios.get(
      `${apiUrl}/officer/applications`,
      { headers }
    );

    setApplications(response.data.applications || []);
    setOfficer(response.data.officer || null);
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        await Promise.all([
          loadInspections(),
          loadApplications(),
        ]);
      } catch (error) {
        console.error("Failed to load inspection data:", error);
        setError("Failed to load inspection data.");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [token]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleStartInspection = async (inspectionId) => {
  setError("");
  setSuccess("");

  try {
    await axios.put(
      `${apiUrl}/inspections/${inspectionId}/start`,
      {},
      { headers }
    );

    await loadInspections();

    setSuccess("Inspection started successfully.");
  } catch (error) {
    console.error("Failed to start inspection:", error);

    setError(
      error.response?.data?.message ||
      "Failed to start inspection."
    );
  }
};

const handleCompleteInspection = async (inspectionId) => {
  setError("");
  setSuccess("");

  const remarks = window.prompt(
    "Enter inspection completion remarks:"
  );

  if (remarks === null) {
    return;
  }

  if (!remarks.trim()) {
    setError("Please enter inspection completion remarks.");
    return;
  }

  try {
    await axios.put(
      `${apiUrl}/inspections/${inspectionId}/complete`,
      { remarks },
      { headers }
    );

    await loadInspections();

    setSuccess("Inspection completed successfully.");
  } catch (error) {
    console.error("Failed to complete inspection:", error);

    setError(
      error.response?.data?.message ||
      "Failed to complete inspection."
    );
  }
};

const handleReportChange = (e) => {
  const { name, value } = e.target;

  setReportForm((prev) => ({
    ...prev,
    [name]: value,
  }));
};

const handleCreateReport = async (inspectionId) => {
  setError("");
  setSuccess("");

  if (!reportForm.result) {
    setError("Please select an inspection result.");
    return;
  }

  try {
    setSubmitting(true);

    await axios.post(
      `${apiUrl}/inspections/${inspectionId}/report`,
      {
        result: reportForm.result,
        findings: reportForm.findings,
        issues: reportForm.issues,
        recommendation: reportForm.recommendation,
      },
      { headers }
    );

    await loadInspections();

    setSelectedInspectionId(null);

    setReportForm({
      result: "PASSED",
      findings: "",
      issues: "",
      recommendation: "",
    });

    setSuccess("Inspection report submitted successfully.");
  } catch (error) {
    console.error("Failed to create inspection report:", error);

    setError(
      error.response?.data?.message ||
      "Failed to submit inspection report."
    );
  } finally {
    setSubmitting(false);
  }
};

  const eligibleApplications = applications.filter(
    (application) =>
      application.status === "UNDER_REVIEW" &&
      application.assigned_officer_id === officer?.id
  );

  const handleScheduleInspection = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.applicationId || !form.scheduledDate || !form.location.trim()) {
      setError("Please fill in all required fields.");
      return;
    }

    if (
      form.conductedBy === "FIELD_WORKER" &&
      (!form.assignedWorkerName.trim() ||
        !form.assignedWorkerContact.trim())
    ) {
      setError("Please enter the field worker's name and contact.");
      return;
    }

    try {
      setSubmitting(true);

      await axios.post(
        `${apiUrl}/inspections/${form.applicationId}`,
        {
          scheduledDate: new Date(form.scheduledDate).toISOString(),
          location: form.location,
          remarks: form.remarks,
          conductedBy: form.conductedBy,
          assignedWorkerName:
            form.conductedBy === "FIELD_WORKER"
              ? form.assignedWorkerName
              : null,
          assignedWorkerContact:
            form.conductedBy === "FIELD_WORKER"
              ? form.assignedWorkerContact
              : null,
        },
        { headers }
      );

      await loadInspections();

      setSuccess("Inspection scheduled successfully.");

      setForm({
        applicationId: "",
        scheduledDate: "",
        location: "",
        remarks: "",
        conductedBy: "OFFICER",
        assignedWorkerName: "",
        assignedWorkerContact: "",
      });
        } catch (error) {
      console.error("Failed to schedule inspection:", error);

      setError(
        error.response?.data?.message ||
        "Failed to schedule inspection. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="project-page">
      <div className="project-page-header">
        <div>
          <h1>Officer Inspections</h1>
          <p>
            Schedule and manage inspections associated with
            industrial applications.
          </p>
        </div>
      </div>

      {!loading && (
        <div className="project-form-section">
          <h2>Schedule New Inspection</h2>

          {error && <p className="error-message">{error}</p>}
          {success && <p className="success-message">{success}</p>}

          <form onSubmit={handleScheduleInspection}>
            <div className="form-group">
              <label>Select Application *</label>

              <select
                name="applicationId"
                value={form.applicationId}
                onChange={handleChange}
                required
              >
                <option value="">Select an application</option>

                {eligibleApplications.map((application) => (
                  <option
                    key={application.id}
                    value={application.id}
                  >
                    {application.application_number} - {application.project_name}
                  </option>
                ))}
              </select>

              {eligibleApplications.length === 0 && (
                <small>
                  No applications currently assigned to you are eligible
                  for inspection.
                </small>
              )}
            </div>

            <div className="form-group">
              <label>Scheduled Date and Time *</label>

              <input
                type="datetime-local"
                name="scheduledDate"
                value={form.scheduledDate}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Inspection Location *</label>

              <input
                type="text"
                name="location"
                value={form.location}
                onChange={handleChange}
                placeholder="Enter inspection location"
                required
              />
            </div>

            <div className="form-group">
              <label>Inspection Remarks</label>

              <textarea
                name="remarks"
                value={form.remarks}
                onChange={handleChange}
                placeholder="Enter inspection instructions or remarks"
              />
            </div>

            <div className="form-group">
              <label>Who will conduct the inspection? *</label>

              <select
                name="conductedBy"
                value={form.conductedBy}
                onChange={handleChange}
              >
                <option value="OFFICER">Department Officer</option>
                <option value="FIELD_WORKER">Field Worker</option>
              </select>
            </div>

            {form.conductedBy === "FIELD_WORKER" && (
              <>
                <div className="form-group">
                  <label>Field Worker Name *</label>

                  <input
                    type="text"
                    name="assignedWorkerName"
                    value={form.assignedWorkerName}
                    onChange={handleChange}
                    placeholder="Enter field worker name"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Field Worker Contact *</label>

                  <input
                    type="text"
                    name="assignedWorkerContact"
                    value={form.assignedWorkerContact}
                    onChange={handleChange}
                    placeholder="Enter contact number"
                    required
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                eligibleApplications.length === 0
              }
            >
              {submitting ? "Scheduling..." : "Schedule Inspection"}
            </button>
          </form>
        </div>
      )}

      {selectedInspectionId !== null && (
  <div className="project-form-section">
    <h2>Create Inspection Report</h2>

    <p>
      Inspection ID: {selectedInspectionId}
    </p>

    <div className="form-group">
      <label>Inspection Result *</label>

      <select
        name="result"
        value={reportForm.result}
        onChange={handleReportChange}
        required
      >
        <option value="PASSED">Passed</option>
        <option value="ISSUES_FOUND">Issues Found</option>
        <option value="FAILED">Failed</option>
      </select>
    </div>

    <div className="form-group">
      <label>Inspection Findings</label>

      <textarea
        name="findings"
        value={reportForm.findings}
        onChange={handleReportChange}
        placeholder="Describe what was observed during inspection"
      />
    </div>

    <div className="form-group">
      <label>Issues Observed</label>

      <textarea
        name="issues"
        value={reportForm.issues}
        onChange={handleReportChange}
        placeholder="Describe any compliance issues found"
      />
    </div>

    <div className="form-group">
      <label>Officer Recommendation</label>

      <textarea
        name="recommendation"
        value={reportForm.recommendation}
        onChange={handleReportChange}
        placeholder="Enter your recommendation"
      />
    </div>

    <button
      type="button"
      onClick={() => handleCreateReport(selectedInspectionId)}
      disabled={submitting}
    >
      {submitting ? "Submitting Report..." : "Submit Inspection Report"}
    </button>

    <button
      type="button"
      onClick={() => setSelectedInspectionId(null)}
      disabled={submitting}
    >
      Cancel
    </button>
  </div>
)}

      <h2>Scheduled Inspections</h2>

      {loading ? (
        <p>Loading inspections...</p>
      ) : inspections.length === 0 ? (
        <div className="project-empty-state">
          <h3>No inspections scheduled</h3>
          <p>
            There are currently no inspections assigned to you.
          </p>
        </div>
      ) : (
        <div className="project-table-wrapper">
          <table className="project-table">
            <thead>
              <tr>
                <th>Application</th>
                <th>Project</th>
                <th>Inspection Type</th>
                <th>Status</th>
                <th>Scheduled Date</th>
                <th>Conducted By</th>
                <th>Worker Details</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {inspections.map((inspection) => (
                <tr key={inspection.id}>
                  <td>{inspection.application_number || "-"}</td>
                  <td>{inspection.project_name || "-"}</td>
                  <td>{inspection.inspection_type || "-"}</td>
                  <td>{inspection.status || "-"}</td>

                  <td>
                    {inspection.scheduled_at
                      ? new Date(inspection.scheduled_at).toLocaleString()
                      : "-"}
                  </td>

                  <td>
                    {inspection.conducted_by === "FIELD_WORKER"
                      ? "Field Worker"
                      : inspection.conducted_by === "OFFICER"
                        ? "Department Officer"
                        : "-"}
                  </td>

                  <td>
                    {inspection.assigned_worker_name
                      ? `${inspection.assigned_worker_name} (${inspection.assigned_worker_contact || "-"})`
                      : "-"}
                  </td>

                      <td>
  {inspection.status === "SCHEDULED" && (
    <button
      type="button"
      onClick={() => handleStartInspection(inspection.id)}
    >
      Start Inspection
    </button>
  )}

  {inspection.status === "IN_PROGRESS" && (
    <button
      type="button"
      onClick={() => handleCompleteInspection(inspection.id)}
    >
      Complete Inspection
    </button>
  )}

  {inspection.status === "COMPLETED" && (
  reports[inspection.id] ? (
    <span>
      Report Submitted: {reports[inspection.id].result}
    </span>
  ) : (
    <button
      type="button"
      onClick={() => {
        setSelectedInspectionId(inspection.id);
        setReportForm({
          result: "PASSED",
          findings: "",
          issues: "",
          recommendation: "",
        });
        setError("");
        setSuccess("");
      }}
    >
      Create Report
    </button>
  )
)}
</td>

                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default Inspections;
