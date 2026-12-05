const mongoose = require("mongoose");
const Property = require("../models/Property");

// ===============================
// DASHBOARD STATISTICS
// ===============================

const getDashboardStats = async (req, res) => {
  try {
    const [
      totalProperties,
      pendingProperties,
      approvedProperties,
      featuredProperties,
      totalUsers,
      viewsResult,
    ] = await Promise.all([
      Property.countDocuments({}),
      Property.countDocuments({ approved: false }),
      Property.countDocuments({ approved: true }),
      Property.countDocuments({ featured: true }),
      mongoose.connection.collection("users").countDocuments({}),
      Property.aggregate([
        {
          $group: {
            _id: null,
            totalViews: { $sum: "$views" },
          },
        },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalProperties,
        pendingProperties,
        approvedProperties,
        featuredProperties,
        totalUsers,
        totalViews: viewsResult[0]?.totalViews || 0,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to load dashboard statistics.",
      error: error.message,
    });
  }
};

// ===============================
// GET ALL PROPERTIES FOR ADMIN
// ===============================

const getAdminProperties = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const itemsPerPage = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (status && status !== "all") {
      if (!["available", "pending", "sold", "rented"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid property status.",
        });
      }

      filter.status = status;
    }

    if (search?.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: "i" } },
        { "location.city": { $regex: search.trim(), $options: "i" } },
        { "location.area": { $regex: search.trim(), $options: "i" } },
      ];
    }

    const skip = (currentPage - 1) * itemsPerPage;

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .populate("agent", "firstName lastName email phone")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(itemsPerPage)
        .lean(),

      Property.countDocuments(filter),
    ]);

    const pages = Math.ceil(total / itemsPerPage);

    res.status(200).json({
      success: true,
      data: {
        properties,
        pagination: {
          total,
          count: properties.length,
          page: currentPage,
          limit: itemsPerPage,
          pages,
          hasNextPage: currentPage < pages,
          hasPrevPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to load properties.",
      error: error.message,
    });
  }
};

// ===============================
// APPROVE PROPERTY
// ===============================

const approveProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    property.approved = true;

    if (property.status === "pending") {
      property.status = "available";
    }

    await property.save();

    res.status(200).json({
      success: true,
      message: "Property approved successfully.",
      property,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to approve property.",
      error: error.message,
    });
  }
};

// ===============================
// UPDATE FEATURED STATUS
// ===============================

const toggleFeaturedProperty = async (req, res) => {
  try {
    const { id } = req.params;
    const { featured } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    if (typeof featured !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "featured must be true or false.",
      });
    }

    const property = await Property.findByIdAndUpdate(
      id,
      { $set: { featured } },
      { new: true, runValidators: true }
    );

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Featured status updated successfully.",
      property,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to update featured status.",
      error: error.message,
    });
  }
};

// ===============================
// DELETE PROPERTY
// ===============================

const deleteAdminProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    await property.deleteOne();

    res.status(200).json({
      success: true,
      message: "Property deleted successfully.",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to delete property.",
      error: error.message,
    });
  }
};

module.exports = {
  getDashboardStats,
  getAdminProperties,
  approveProperty,
  toggleFeaturedProperty,
  deleteAdminProperty,
};
