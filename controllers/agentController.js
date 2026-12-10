const Property = require("../models/Property");

// ===============================
// AGENT DASHBOARD STATISTICS
// ===============================

const getAgentDashboardStats = async (req, res) => {
  try {
    const agentId = req.user._id;

    const [
      totalProperties,
      approvedProperties,
      pendingProperties,
      featuredProperties,
      viewsResult,
      recentProperties,
    ] = await Promise.all([
      Property.countDocuments({ agent: agentId }),

      Property.countDocuments({
        agent: agentId,
        approved: true,
      }),

      Property.countDocuments({
        agent: agentId,
        approved: false,
      }),

      Property.countDocuments({
        agent: agentId,
        featured: true,
      }),

      Property.aggregate([
        { $match: { agent: agentId } },
        {
          $group: {
            _id: null,
            totalViews: { $sum: "$views" },
          },
        },
      ]),

      Property.find({ agent: agentId })
        .select(
          "title price currency purpose propertyType location images status approved featured views createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const totalViews = viewsResult[0]?.totalViews || 0;

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          totalProperties,
          approvedProperties,
          pendingProperties,
          featuredProperties,
          totalViews,
        },
        recentProperties,
      },
    });
  } catch (error) {
    console.error("Agent dashboard stats error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load agent dashboard statistics.",
    });
  }
};

// ===============================
// GET AGENT'S OWN PROPERTIES
// ===============================

const getAgentProperties = async (req, res) => {
  try {
    const agentId = req.user._id;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const { search, status, approval } = req.query;

    // Always restrict results to the logged-in agent.
    const filter = {
      agent: agentId,
    };

    if (status) {
      filter.status = status;
    }

    if (approval === "approved") {
      filter.approved = true;
    } else if (approval === "pending") {
      filter.approved = false;
    }

    if (search?.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const searchRegex = new RegExp(escapedSearch, "i");

      filter.$or = [
        { title: searchRegex },
        { "location.city": searchRegex },
        { "location.area": searchRegex },
      ];
    }

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select(
          "title description price currency purpose propertyType location images status approved featured views createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Property.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        properties,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error("Get agent properties error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load your properties.",
    });
  }
};

// ===============================
// GET ONE OF AGENT'S OWN PROPERTIES
// ===============================

const getAgentProperty = async (req, res) => {
  try {
    const property = await Property.findOne({
      _id: req.params.id,
      agent: req.user._id,
    }).lean();

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: property,
    });
  } catch (error) {
    console.error("Get agent property error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to load property details.",
    });
  }
};

module.exports = {
  getAgentDashboardStats,
  getAgentProperties,
  getAgentProperty,
};
