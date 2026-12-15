const express = require("express");

const {
  getDashboardStats,
  getAdminProperties,
  approveProperty,
  toggleFeaturedProperty,
  deleteAdminProperty,
  getAdminProperty,

  // User management
  getAdminUsers,
  getAdminUser,
  promoteUserToAgent,
  updateUserStatus,
  getAdminAgents,
  getAdminAgent,
  getAdminAgentStats,
} = require("../controllers/adminController");

const { protect, authorize } = require("../middlewares/authMiddleware");

const router = express.Router();

// All admin routes require an authenticated admin
// router.use(protect, authorize("admin"));

// ===============================
// DASHBOARD
// ===============================

router.get("/dashboard", getDashboardStats);

// ===============================
// AGENT MANAGEMENT
// ===============================

router.get("/agents/stats", getAdminAgentStats);
router.get("/agents", getAdminAgents);
router.get("/agents/:id", getAdminAgent);

// ===============================
// PROPERTY MANAGEMENT
// ===============================

router.get("/properties", getAdminProperties);
router.get("/properties/:id", getAdminProperty);

router.patch("/properties/:id/approve", approveProperty);
router.patch("/properties/:id/featured", toggleFeaturedProperty);

// router.delete("/properties/:id", deleteAdminProperty);
router.delete("/properties/:id", (req, res) => {
  res.status(403).json({
    message: "Unauthorized , its a demo account",
  });
});
// ===============================
// USER MANAGEMENT
// ===============================

router.get("/users", getAdminUsers);
router.get("/users/:id", getAdminUser);

router.patch("/users/:id/promote", promoteUserToAgent);
router.patch("/users/:id/status", updateUserStatus);

module.exports = router;
