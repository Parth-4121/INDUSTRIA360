
const express = require("express");

const {
  getOfficerApplicationsController,
} = require("../controllers/officerApplicationController");

const {
  assignApplicationToOfficerController,
} = require("../controllers/officerAssignmentController");

const {
  reviewApplicationController,
} = require("../controllers/officerReviewController");

const {
  getApplicationDocumentsController,
  reviewApplicationDocumentController,
} = require("../controllers/applicationDocumentReviewController");

const {
  authenticateToken,
} = require("../middleware/authMiddleware");

const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");

const router = express.Router();

// Get officer applications
router.get(
  "/",
  authenticateToken,
  authorizeRoles("OFFICER"),
  getOfficerApplicationsController
);

// Assign application to officer
router.post(
  "/:applicationId/assign",
  authenticateToken,
  authorizeRoles("OFFICER"),
  assignApplicationToOfficerController
);

// Get documents for a specific application
router.get(
  "/:applicationId/documents",
  authenticateToken,
  authorizeRoles("OFFICER"),
  getApplicationDocumentsController
);

// Review an individual application document
router.put(
  "/:applicationId/documents/review",
  authenticateToken,
  authorizeRoles("OFFICER"),
  reviewApplicationDocumentController
);

// Final application approval or rejection
router.put(
  "/:applicationId/review",
  authenticateToken,
  authorizeRoles("OFFICER"),
  reviewApplicationController
);

module.exports = router;
