const mongoose = require("mongoose");
const Property = require("../models/Property");
const cloudinary = require("../config/cloudinary");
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
      Property.countDocuments({
        featured: true,
        approved: true,
      }),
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
    const { page = 1, limit = 10, status, search, approved } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const itemsPerPage = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (approved !== undefined) {
      if (!["true", "false"].includes(approved)) {
        return res.status(400).json({
          success: false,
          message: "Invalid approved filter.",
        });
      }

      filter.approved = approved === "true";
    }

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

// const deleteAdminProperty = async (req, res) => {
//   try {
//     const { id } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(id)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid property ID.",
//       });
//     }

//     const property = await Property.findById(id);

//     if (!property) {
//       return res.status(404).json({
//         success: false,
//         message: "Property not found.",
//       });
//     }

//     await property.deleteOne();

//     res.status(200).json({
//       success: true,
//       message: "Property deleted successfully.",
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "Unable to delete property.",
//       error: error.message,
//     });
//   }
// };

const deleteAdminProperty = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate property ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    // Find property
    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    // Get Cloudinary public IDs
    const publicIds = (property.images || [])
      .map((image) => image.publicId)
      .filter(Boolean);

    // Make sure every image has a publicId
    if (publicIds.length !== (property.images || []).length) {
      return res.status(409).json({
        success: false,
        message:
          "Some property images are missing their Cloudinary public IDs. Property was not deleted.",
      });
    }

    // Delete images from Cloudinary
    const results = await Promise.allSettled(
      publicIds.map((publicId) =>
        cloudinary.uploader.destroy(publicId, {
          resource_type: "image",
          type: "upload",
          invalidate: true,
        })
      )
    );

    // Check for failed Cloudinary deletions
    const failedDeletions = results.filter(
      (result) => result.status === "rejected"
    );

    if (failedDeletions.length > 0) {
      return res.status(502).json({
        success: false,
        message:
          "Some images could not be deleted from Cloudinary. Property was not deleted.",
        failedImages: failedDeletions.length,
      });
    }

    // Delete property from MongoDB only after successful cleanup
    await property.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Property and its images deleted successfully.",
    });
  } catch (error) {
    console.error("ADMIN PROPERTY DELETE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete property.",
      error: error.message,
    });
  }
};
const getAdminProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    const property = await Property.findById(id).populate(
      "agent",
      "firstName lastName email phone profileImage"
    );

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    res.status(200).json({
      success: true,
      property,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to load property details.",
      error: error.message,
    });
  }
};

// ===============================
// GET ALL USERS
// ===============================

const getAdminUsers = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, role, status } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const itemsPerPage = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    // Filter by role
    if (role && role !== "all") {
      if (!["buyer", "agent", "admin"].includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user role.",
        });
      }

      filter.role = role;
    }

    // Filter by account status
    if (status && status !== "all") {
      if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status.",
        });
      }

      filter.isActive = status === "active";
    }

    // Search by name or email
    if (search?.trim()) {
      const searchTerm = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { firstName: { $regex: searchTerm, $options: "i" } },
        { lastName: { $regex: searchTerm, $options: "i" } },
        { email: { $regex: searchTerm, $options: "i" } },
      ];
    }

    const skip = (currentPage - 1) * itemsPerPage;
    const usersCollection = mongoose.connection.collection("users");

    const [users, total] = await Promise.all([
      usersCollection
        .find(filter, {
          projection: {
            password: 0,
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(itemsPerPage)
        .toArray(),

      usersCollection.countDocuments(filter),
    ]);

    const pages = Math.ceil(total / itemsPerPage);

    return res.status(200).json({
      success: true,
      data: {
        users,
        pagination: {
          total,
          count: users.length,
          page: currentPage,
          limit: itemsPerPage,
          pages,
          hasNextPage: currentPage < pages,
          hasPrevPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    console.error("GET ADMIN USERS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load users.",
      error: error.message,
    });
  }
};

// ===============================
// GET USER DETAILS
// ===============================

const getAdminUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const usersCollection = mongoose.connection.collection("users");

    const user = await usersCollection.findOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { projection: { password: 0 } }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const properties = await Property.find({ agent: user._id })
      .select(
        "title price currency purpose propertyType location status approved featured images createdAt"
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        user,
        properties,
      },
    });
  } catch (error) {
    console.error("GET ADMIN USER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load user details.",
      error: error.message,
    });
  }
};

// ===============================
// PROMOTE BUYER TO AGENT
// ===============================

const promoteUserToAgent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const usersCollection = mongoose.connection.collection("users");
    const userId = new mongoose.Types.ObjectId(id);

    const user = await usersCollection.findOne(
      { _id: userId },
      { projection: { password: 0 } }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin accounts cannot be modified through this action.",
      });
    }

    if (user.role === "agent") {
      return res.status(200).json({
        success: true,
        message: "User is already an agent.",
        user,
      });
    }

    if (user.role !== "buyer") {
      return res.status(400).json({
        success: false,
        message: "Only buyers can be promoted to agents.",
      });
    }

    await usersCollection.updateOne(
      { _id: userId, role: "buyer" },
      {
        $set: {
          role: "agent",
          updatedAt: new Date(),
        },
      }
    );

    const updatedUser = await usersCollection.findOne(
      { _id: userId },
      { projection: { password: 0 } }
    );

    return res.status(200).json({
      success: true,
      message: "User promoted to agent successfully.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("PROMOTE USER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to promote user.",
      error: error.message,
    });
  }
};

// ===============================
// UPDATE USER ACCOUNT STATUS
// ===============================

const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const userId = new mongoose.Types.ObjectId(id);

    // Prevent admins from changing their own account status
    if (String(req.user._id) === String(userId)) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own account status.",
      });
    }

    const usersCollection = mongoose.connection.collection("users");

    const user = await usersCollection.findOne({ _id: userId });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Protect all admin accounts
    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin account status cannot be changed through this action.",
      });
    }

    await usersCollection.updateOne(
      { _id: userId, role: { $ne: "admin" } },
      {
        $set: {
          isActive,
          updatedAt: new Date(),
        },
      }
    );

    const updatedUser = await usersCollection.findOne(
      { _id: userId },
      { projection: { password: 0 } }
    );

    return res.status(200).json({
      success: true,
      message: `User account ${
        isActive ? "activated" : "deactivated"
      } successfully.`,
      user: updatedUser,
    });
  } catch (error) {
    console.error("UPDATE USER STATUS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update user status.",
      error: error.message,
    });
  }
};

// ===============================
// GET ALL AGENTS
// ===============================

const getAdminAgents = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, status } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const itemsPerPage = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const usersCollection = mongoose.connection.collection("users");

    const filter = { role: "agent" };

    if (status && status !== "all") {
      if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status.",
        });
      }

      filter.isActive = status === "active";
    }

    if (search?.trim()) {
      const searchTerm = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { firstName: { $regex: searchTerm, $options: "i" } },
        { lastName: { $regex: searchTerm, $options: "i" } },
        { email: { $regex: searchTerm, $options: "i" } },
      ];
    }

    const skip = (currentPage - 1) * itemsPerPage;

    const [agents, total] = await Promise.all([
      usersCollection
        .aggregate([
          { $match: filter },
          { $sort: { createdAt: -1 } },
          { $skip: skip },
          { $limit: itemsPerPage },
          {
            $lookup: {
              from: "properties",
              localField: "_id",
              foreignField: "agent",
              as: "agentProperties",
            },
          },
          {
            $addFields: {
              totalProperties: { $size: "$agentProperties" },
              approvedProperties: {
                $size: {
                  $filter: {
                    input: "$agentProperties",
                    as: "property",
                    cond: { $eq: ["$$property.approved", true] },
                  },
                },
              },
              pendingProperties: {
                $size: {
                  $filter: {
                    input: "$agentProperties",
                    as: "property",
                    cond: { $eq: ["$$property.approved", false] },
                  },
                },
              },
              totalViews: {
                $sum: "$agentProperties.views",
              },
            },
          },
          {
            $project: {
              password: 0,
              agentProperties: 0,
            },
          },
        ])
        .toArray(),

      usersCollection.countDocuments(filter),
    ]);

    const pages = Math.ceil(total / itemsPerPage);

    return res.status(200).json({
      success: true,
      data: {
        agents,
        pagination: {
          total,
          count: agents.length,
          page: currentPage,
          limit: itemsPerPage,
          pages,
          hasNextPage: currentPage < pages,
          hasPrevPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    console.error("GET ADMIN AGENTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load agents.",
      error: error.message,
    });
  }
};

// ===============================
// GET AGENT DETAILS
// ===============================

const getAdminAgent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid agent ID.",
      });
    }

    const usersCollection = mongoose.connection.collection("users");

    const agent = await usersCollection.findOne(
      {
        _id: new mongoose.Types.ObjectId(id),
        role: "agent",
      },
      {
        projection: { password: 0 },
      }
    );

    if (!agent) {
      return res.status(404).json({
        success: false,
        message: "Agent not found.",
      });
    }

    const [properties, statistics] = await Promise.all([
      Property.find({ agent: agent._id })
        .select(
          "title price currency purpose propertyType location status approved featured views images createdAt"
        )
        .sort({ createdAt: -1 })
        .lean(),

      Property.aggregate([
        { $match: { agent: agent._id } },
        {
          $group: {
            _id: null,
            totalProperties: { $sum: 1 },
            approvedProperties: {
              $sum: {
                $cond: [{ $eq: ["$approved", true] }, 1, 0],
              },
            },
            pendingProperties: {
              $sum: {
                $cond: [{ $eq: ["$approved", false] }, 1, 0],
              },
            },
            featuredProperties: {
              $sum: {
                $cond: [{ $eq: ["$featured", true] }, 1, 0],
              },
            },
            totalViews: { $sum: "$views" },
          },
        },
      ]),
    ]);

    const stats = statistics[0] || {
      totalProperties: 0,
      approvedProperties: 0,
      pendingProperties: 0,
      featuredProperties: 0,
      totalViews: 0,
    };

    return res.status(200).json({
      success: true,
      data: {
        agent,
        statistics: stats,
        properties,
      },
    });
  } catch (error) {
    console.error("GET ADMIN AGENT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load agent details.",
      error: error.message,
    });
  }
};

// ===============================
// GET AGENT STATISTICS
// ===============================

const getAdminAgentStats = async (req, res) => {
  try {
    const usersCollection = mongoose.connection.collection("users");

    const [totalAgents, activeAgents, inactiveAgents, propertyStats] =
      await Promise.all([
        usersCollection.countDocuments({ role: "agent" }),
        usersCollection.countDocuments({
          role: "agent",
          isActive: true,
        }),
        usersCollection.countDocuments({
          role: "agent",
          isActive: false,
        }),
        Property.aggregate([
          {
            $lookup: {
              from: "users",
              localField: "agent",
              foreignField: "_id",
              as: "agentData",
            },
          },
          { $unwind: "$agentData" },
          { $match: { "agentData.role": "agent" } },
          {
            $group: {
              _id: null,
              totalProperties: { $sum: 1 },
              approvedProperties: {
                $sum: {
                  $cond: [{ $eq: ["$approved", true] }, 1, 0],
                },
              },
              pendingProperties: {
                $sum: {
                  $cond: [{ $eq: ["$approved", false] }, 1, 0],
                },
              },
              totalViews: { $sum: "$views" },
            },
          },
        ]),
      ]);

    const stats = propertyStats[0] || {
      totalProperties: 0,
      approvedProperties: 0,
      pendingProperties: 0,
      totalViews: 0,
    };

    return res.status(200).json({
      success: true,
      data: {
        totalAgents,
        activeAgents,
        inactiveAgents,
        ...stats,
      },
    });
  } catch (error) {
    console.error("GET ADMIN AGENT STATS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load agent statistics.",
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
  getAdminProperty,

  // User management
  getAdminUsers,
  getAdminUser,
  promoteUserToAgent,
  updateUserStatus,

  // Agent management
  getAdminAgents,
  getAdminAgent,
  getAdminAgentStats,
};
