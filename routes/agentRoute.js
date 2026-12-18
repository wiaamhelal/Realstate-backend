const express = require("express");

const {
  getAgentDashboardStats,
  getAgentProperties,
  getAgentProperty,
} = require("../controllers/agentController");

const { protect, authorize } = require("../middlewares/authMiddleware");
const { uploadPropertyImages } = require("../middlewares/uploadMiddleware");

const {
  cloudinaryUploadMiddleware,
} = require("../middlewares/cloudinaryUploadMiddleware");
const { updateProperty } = require("../controllers/propertyControler");
const router = express.Router();

// All agent routes require an authenticated agent
router.use(protect, authorize("agent"));

// ===============================
// AGENT DASHBOARD
// ===============================

router.get("/dashboard", getAgentDashboardStats);

// ===============================
// AGENT PROPERTIES
// ===============================

router.get("/properties", getAgentProperties);

router.get("/properties/:id", getAgentProperty);
router.patch(
  "/properties/:id",
  uploadPropertyImages,
  cloudinaryUploadMiddleware,
  updateProperty
);
module.exports = router;
