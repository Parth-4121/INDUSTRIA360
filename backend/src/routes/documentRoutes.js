const express = require("express");

const {
  getDocumentsForProject,
  getApplicationDocumentRequirements,
  getDocumentsForApplication,
  uploadProjectDocument,
} = require("../controllers/documentController");

const {
  authenticateToken,
} = require("../middleware/authMiddleware");

const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");

const upload = require("../middleware/uploadMiddleware");

const router = express.Router();

router.get(
  "/application/:applicationId",
  authenticateToken,
  authorizeRoles("ENTREPRENEUR"),
  getDocumentsForApplication
);

router.get(
  "/:projectId",
  authenticateToken,
  authorizeRoles("ENTREPRENEUR"),
  getDocumentsForProject
);

router.get(
  "/application/:applicationId/requirements",
  authenticateToken,
  authorizeRoles("ENTREPRENEUR"),
  getApplicationDocumentRequirements
);

router.post(
  "/:projectId/upload",
  authenticateToken,
  authorizeRoles("ENTREPRENEUR"),
  upload.single("document"),
  uploadProjectDocument
);

module.exports = router;