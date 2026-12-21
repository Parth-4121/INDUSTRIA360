
const {
  getApplicationDocuments,
  reviewApplicationDocument,
} = require("../services/applicationDocumentReviewService");

// =====================================================
// 1. GET DOCUMENTS FOR AN ASSIGNED APPLICATION
// =====================================================

const getApplicationDocumentsController = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const officerUserId = req.user.userId;

    const result = await getApplicationDocuments(
      applicationId,
      officerUserId
    );

    if (result.error) {
      const statusCodes = {
        APPLICATION_NOT_FOUND: 404,
        OFFICER_NOT_FOUND: 403,
        DEPARTMENT_MISMATCH: 403,
        NOT_ASSIGNED_TO_OFFICER: 403,
        INVALID_APPLICATION_STATUS: 400,
      };

      return res.status(statusCodes[result.error] || 400).json({
        success: false,
        message: result.error,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Application documents retrieved successfully",
      application: result.application,
      documents: result.documents,
      reviewHistory: result.reviewHistory,
    });
  } catch (error) {
    console.error(
      "GET APPLICATION DOCUMENTS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve application documents",
    });
  }
};

// =====================================================
// 2. ACCEPT DOCUMENT OR REQUEST CORRECTION
// =====================================================

const reviewApplicationDocumentController = async (req, res) => {
  try {
    const { applicationId } = req.params;

    const {
      projectDocumentId,
      decision,
      remarks,
    } = req.body;

    if (!projectDocumentId || !decision) {
      return res.status(400).json({
        success: false,
        message: "projectDocumentId and decision are required",
      });
    }

    const result = await reviewApplicationDocument({
      applicationId,
      projectDocumentId,
      officerUserId: req.user.userId,
      decision,
      remarks,
      ipAddress: req.ip,
    });

    if (result.error) {
      const statusCodes = {
        APPLICATION_NOT_FOUND: 404,
        OFFICER_NOT_FOUND: 403,
        DEPARTMENT_MISMATCH: 403,
        NOT_ASSIGNED_TO_OFFICER: 403,
        INVALID_APPLICATION_STATUS: 400,
        INVALID_DECISION: 400,
        CORRECTION_REASON_REQUIRED: 400,
        DOCUMENT_NOT_FOUND_OR_NOT_REQUIRED: 404,
      };

      return res.status(statusCodes[result.error] || 400).json({
        success: false,
        message: result.error,
      });
    }

    return res.status(200).json({
      success: true,
      message:
        decision === "ACCEPTED"
          ? "Document accepted successfully"
          : "Document correction requested successfully",
      review: result.review,
    });
  } catch (error) {
    console.error(
      "REVIEW APPLICATION DOCUMENT ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to review application document",
    });
  }
};

module.exports = {
  getApplicationDocumentsController,
  reviewApplicationDocumentController,
};
