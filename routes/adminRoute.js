const express = require("express");

const {
  getDashboardStats,
  getAdminProperties,
  approveProperty,
  toggleFeaturedProperty,
  deleteAdminProperty,
} = require("../controllers/adminController");

const { protect, authorize } = require("../middlewares/authMiddleware");

const router = express.Router();

// All admin routes require an authenticated admin
router.use(protect, authorize("admin"));

// Dashboard
router.get("/dashboard", getDashboardStats);

// Property management
router.get("/properties", getAdminProperties);

router.patch("/properties/:id/approve", approveProperty);

router.patch("/properties/:id/featured", toggleFeaturedProperty);

router.delete("/properties/:id", deleteAdminProperty);

module.exports = router;
