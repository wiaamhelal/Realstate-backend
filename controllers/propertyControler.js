const mongoose = require("mongoose");
const Property = require("../models/Property");
const cloudinary = require("../config/cloudinary");
const allowedPropertyTypes = [
  "apartment",
  "villa",
  "townhouse",
  "penthouse",
  "office",
  "shop",
  "warehouse",
  "land",
];

const allowedPurposes = ["sale", "rent"];

// const allowedStatuses = ["available", "sold", "rented", "pending"];

const allowedSortOptions = [
  "newest",
  "oldest",
  "price_asc",
  "price_desc",
  "views",
];

const validateNumber = (
  value,
  fieldName,
  { min = 0, max = Infinity, integer = false } = {}
) => {
  if (value === undefined) {
    return null;
  }

  if (value.trim() === "") {
    return `${fieldName} cannot be empty`;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return `${fieldName} must be a valid number`;
  }

  if (integer && !Number.isInteger(number)) {
    return `${fieldName} must be an integer`;
  }

  if (number < min) {
    return `${fieldName} must be at least ${min}`;
  }

  if (number > max) {
    return `${fieldName} cannot exceed ${max}`;
  }

  return null;
};

// ===============================
// GET ALL PROPERTIES
// ===============================

const getProperties = async (req, res) => {
  try {
    // const {
    //   purpose,
    //   propertyType,
    //   city,
    //   area,
    //   bedrooms,
    //   bathrooms,
    //   status,
    //   featured,
    //   page = 1,
    //   limit = 12,
    //   sort = "newest",
    // } = req.query;
    const {
      purpose,
      propertyType,
      city,
      area,

      bedrooms,
      bathrooms,

      minBedrooms,
      maxBedrooms,
      minBathrooms,
      maxBathrooms,

      minPrice,
      maxPrice,

      minArea,
      maxArea,

      featured,
      amenities,

      page = 1,
      limit = 12,
      sort = "newest",
    } = req.query;

    // Validate enum query parameters
    if (purpose && !allowedPurposes.includes(purpose)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purpose. Use sale or rent.",
      });
    }

    if (propertyType && !allowedPropertyTypes.includes(propertyType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property type.",
      });
    }

    // if (status && !allowedStatuses.includes(status)) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "Invalid property status.",
    //   });
    // }

    if (!allowedSortOptions.includes(sort)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sort option.",
      });
    }

    // Validate numeric parameters
    const numericFields = [
      ["minPrice", minPrice, { min: 0 }],
      ["maxPrice", maxPrice, { min: 0 }],
      ["minArea", minArea, { min: 0 }],
      ["maxArea", maxArea, { min: 0 }],
      ["bedrooms", bedrooms, { min: 0, integer: true }],
      ["bathrooms", bathrooms, { min: 0, integer: true }],
      ["minBedrooms", minBedrooms, { min: 0, integer: true }],
      ["maxBedrooms", maxBedrooms, { min: 0, integer: true }],
      ["minBathrooms", minBathrooms, { min: 0, integer: true }],
      ["maxBathrooms", maxBathrooms, { min: 0, integer: true }],
      ["page", String(page), { min: 1, integer: true }],
      ["limit", String(limit), { min: 1, max: 100, integer: true }],
    ];

    for (const [field, value, options] of numericFields) {
      const error = validateNumber(value, field, options);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error,
        });
      }
    }

    // Validate min/max ranges
    const ranges = [
      ["minPrice", minPrice, "maxPrice", maxPrice],
      ["minArea", minArea, "maxArea", maxArea],
      ["minBedrooms", minBedrooms, "maxBedrooms", maxBedrooms],
      ["minBathrooms", minBathrooms, "maxBathrooms", maxBathrooms],
    ];

    for (const [minName, minValue, maxName, maxValue] of ranges) {
      if (
        minValue !== undefined &&
        maxValue !== undefined &&
        Number(minValue) > Number(maxValue)
      ) {
        return res.status(400).json({
          success: false,
          message: `${minName} cannot be greater than ${maxName}.`,
        });
      }
    }

    // Prevent conflicting exact and range filters
    if (
      bedrooms !== undefined &&
      (minBedrooms !== undefined || maxBedrooms !== undefined)
    ) {
      return res.status(400).json({
        success: false,
        message: "Use bedrooms or bedroom range, not both.",
      });
    }

    if (
      bathrooms !== undefined &&
      (minBathrooms !== undefined || maxBathrooms !== undefined)
    ) {
      return res.status(400).json({
        success: false,
        message: "Use bathrooms or bathroom range, not both.",
      });
    }

    // Validate featured
    if (featured !== undefined && !["true", "false"].includes(featured)) {
      return res.status(400).json({
        success: false,
        message: "featured must be true or false.",
      });
    }

    // ==========================
    // BUILD FILTER
    // ==========================

    // const filter = {};
    const filter = {
      status: "available",
      approved: true,
    };

    // ==========================
    // PRICE FILTER
    // ==========================

    // if (minPrice || maxPrice) {
    //   filter.price = {};

    //   if (minPrice) {
    //     filter.price.$gte = Number(minPrice);
    //   }

    //   if (maxPrice) {
    //     filter.price.$lte = Number(maxPrice);
    //   }
    // }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};

      if (minPrice !== undefined) {
        filter.price.$gte = Number(minPrice);
      }

      if (maxPrice !== undefined) {
        filter.price.$lte = Number(maxPrice);
      }
    }

    // ==========================
    // AREA FILTER
    // ==========================

    // if (minArea || maxArea) {
    //   filter.area = {};

    //   if (minArea) {
    //     filter.area.$gte = Number(minArea);
    //   }

    //   if (maxArea) {
    //     filter.area.$lte = Number(maxArea);
    //   }
    // }

    if (minArea !== undefined || maxArea !== undefined) {
      filter.area = {};

      if (minArea !== undefined) {
        filter.area.$gte = Number(minArea);
      }

      if (maxArea !== undefined) {
        filter.area.$lte = Number(maxArea);
      }
    }

    // ==========================
    // BEDROOMS FILTER
    // ==========================

    // if (minBedrooms || maxBedrooms) {
    //   filter.bedrooms = {};

    //   if (minBedrooms) {
    //     filter.bedrooms.$gte = Number(minBedrooms);
    //   }

    //   if (maxBedrooms) {
    //     filter.bedrooms.$lte = Number(maxBedrooms);
    //   }
    // }

    if (bedrooms !== undefined) {
      filter.bedrooms = Number(bedrooms);
    }

    if (bathrooms !== undefined) {
      filter.bathrooms = Number(bathrooms);
    }

    // ==========================
    // BATHROOMS FILTER
    // ==========================

    if (minBathrooms || maxBathrooms) {
      filter.bathrooms = {};

      if (minBathrooms) {
        filter.bathrooms.$gte = Number(minBathrooms);
      }

      if (maxBathrooms) {
        filter.bathrooms.$lte = Number(maxBathrooms);
      }
    }
    // ==========================
    // AMENITIES FILTER
    // ==========================

    if (amenities) {
      const amenitiesArray = amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      if (amenitiesArray.length > 0) {
        filter.amenities = {
          $all: amenitiesArray,
        };
      }
    }
    if (purpose) {
      filter.purpose = purpose;
    }

    if (propertyType) {
      filter.propertyType = propertyType;
    }

    if (city) {
      filter["location.city"] = city;
    }

    if (area) {
      filter["location.area"] = area;
    }

    if (bedrooms) {
      filter.bedrooms = Number(bedrooms);
    }

    if (bathrooms) {
      filter.bathrooms = Number(bathrooms);
    }

    // if (status) {
    //   filter.status = status;
    // }

    if (featured !== undefined) {
      filter.featured = featured === "true";
    }

    // ==========================
    // PAGINATION
    // ==========================

    const currentPage = Math.max(Number(page) || 1, 1);

    const itemsPerPage = Math.min(Math.max(Number(limit) || 12, 1), 100);

    const skip = (currentPage - 1) * itemsPerPage;

    // ==========================
    // SORTING
    // ==========================

    let sortOption = {};

    switch (sort) {
      case "price_asc":
        sortOption = { price: 1 };
        break;

      case "price_desc":
        sortOption = { price: -1 };
        break;

      case "oldest":
        sortOption = { createdAt: 1 };
        break;

      case "views":
        sortOption = { views: -1 };
        break;

      case "newest":
      default:
        sortOption = { createdAt: -1 };
        break;
    }

    // ==========================
    // QUERY
    // ==========================

    const total = await Property.countDocuments(filter);

    const properties = await Property.find(filter)
      .populate("agent", "firstName lastName email phone profileImage")
      .sort(sortOption)
      .skip(skip)
      .limit(itemsPerPage)
      .lean();

    // ==========================
    // PAGINATION INFO
    // ==========================

    const totalPages = Math.ceil(total / itemsPerPage);

    // res.status(200).json({
    //   success: true,

    //   count: properties.length,

    //   total,

    //   page: currentPage,

    //   limit: itemsPerPage,

    //   pages: totalPages,

    //   hasNextPage: currentPage < totalPages,

    //   hasPrevPage: currentPage > 1,

    //   properties,
    // });
    res.status(200).json({
      success: true,

      data: {
        properties,

        pagination: {
          total,
          count: properties.length,
          page: currentPage,
          limit: itemsPerPage,
          pages: totalPages,
          hasNextPage: currentPage < totalPages,
          hasPrevPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const viewProperty = async (req, res) => {
  try {
    const property = await Property.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "available",
        approved: true,
      },
      {
        $inc: { views: 1 },
      },
      {
        new: true,
      }
    );

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    res.status(200).json({
      success: true,
      views: property.views,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to update property views",
      error: error.message,
    });
  }
};

// ===============================
// GET SINGLE PROPERTY
// ===============================

const getProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID",
      });
    }

    // const property = await Property.findById(id).populate(
    //   "agent",
    //   "firstName lastName email profileImage"
    // );

    const property = await Property.findOne({
      _id: id,
      status: "available",
      approved: true,
    }).populate("agent", "firstName lastName email profileImage");

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    res.status(200).json({
      success: true,
      property,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ===============================
// CREATE PROPERTY
// ===============================

const createProperty = async (req, res) => {
  try {
    console.log("BODY:", req.body);
    console.log("UPLOADED FILES:", req.files?.length || 0);

    const {
      title,
      description,
      propertyType,
      purpose,
      price,
      currency,
      bedrooms,
      bathrooms,
      area,
      areaUnit,
      amenities,
    } = req.body;

    // Parse location from JSON string
    let location;

    console.log("RAW LOCATION:", req.body.location);
    console.log("LOCATION TYPE:", typeof req.body.location);
    console.log("========== CREATE PROPERTY ==========");
    console.log("BODY:", req.body);
    console.log("FILES:", req.files);
    console.log("UPLOADED IMAGES:", req.uploadedImages);

    try {
      location =
        typeof req.body.location === "string"
          ? JSON.parse(req.body.location)
          : req.body.location;
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid location format. Please provide valid JSON.",
      });
    }

    // Validate required fields
    if (
      !title ||
      !description ||
      !propertyType ||
      !purpose ||
      price === undefined ||
      price === "" ||
      area === undefined ||
      area === "" ||
      !location?.city ||
      !location?.area
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required property fields",
      });
    }

    // Get agent from authenticated user
    const agent = req.user._id;

    // Convert numeric fields
    const property = await Property.create({
      title,
      description,
      propertyType,
      purpose,
      price: Number(price),
      currency,
      bedrooms: Number(bedrooms || 0),
      bathrooms: Number(bathrooms || 0),
      area: Number(area),
      areaUnit,
      location,
      // images: [],
      images: req.uploadedImages || [],
      amenities: amenities
        ? Array.isArray(amenities)
          ? amenities
          : [amenities]
        : [],
      agent,
    });

    const populatedProperty = await property.populate(
      "agent",
      "firstName lastName email profileImage"
    );

    return res.status(201).json({
      success: true,
      message: "Property created successfully",
      property: populatedProperty,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ===============================
// UPDATE PROPERTY
// ===============================

// const updateProperty = async (req, res) => {
//   const uploadedImages = req.uploadedImages || [];
//   let savedToDatabase = false;

//   const cleanupNewImages = async () => {
//     const validImages = uploadedImages.filter((image) => image.publicId);

//     return Promise.allSettled(
//       validImages.map((image) =>
//         cloudinary.uploader.destroy(image.publicId, {
//           resource_type: "image",
//           type: "upload",
//           invalidate: true,
//         })
//       )
//     );
//   };

//   try {
//     const { id } = req.params;

//     // Validate property ID
//     if (!mongoose.Types.ObjectId.isValid(id)) {
//       await cleanupNewImages();

//       return res.status(400).json({
//         success: false,
//         message: "Invalid property ID",
//       });
//     }

//     const property = await Property.findById(id);

//     if (!property) {
//       await cleanupNewImages();

//       return res.status(404).json({
//         success: false,
//         message: "Property not found",
//       });
//     }

//     // Validate newly uploaded images
//     if (uploadedImages.some((image) => !image.publicId)) {
//       await cleanupNewImages();

//       return res.status(400).json({
//         success: false,
//         message: "An uploaded image is missing its Cloudinary public ID.",
//       });
//     }

//     const allowedFields = [
//       "title",
//       "description",
//       "propertyType",
//       "purpose",
//       "price",
//       "currency",
//       "bedrooms",
//       "bathrooms",
//       "area",
//       "areaUnit",
//       "location",
//       "amenities",
//       "status",
//       "featured",
//       "approved",
//     ];

//     allowedFields.forEach((field) => {
//       if (req.body[field] !== undefined) {
//         property[field] = req.body[field];
//       }
//     });

//     const oldImages = property.images || [];

//     // Keep all existing images by default
//     let keepImageIds = oldImages.map((image) => image.publicId).filter(Boolean);

//     // Optional list of images to keep
//     if (req.body.keepImageIds !== undefined) {
//       let parsedIds = req.body.keepImageIds;

//       if (typeof parsedIds === "string") {
//         try {
//           parsedIds = JSON.parse(parsedIds);
//         } catch {
//           await cleanupNewImages();

//           return res.status(400).json({
//             success: false,
//             message: "keepImageIds must contain valid JSON.",
//           });
//         }
//       }

//       if (
//         !Array.isArray(parsedIds) ||
//         !parsedIds.every((item) => typeof item === "string")
//       ) {
//         await cleanupNewImages();

//         return res.status(400).json({
//           success: false,
//           message: "keepImageIds must be an array of public IDs.",
//         });
//       }

//       const existingIds = oldImages
//         .map((image) => image.publicId)
//         .filter(Boolean);

//       const invalidIds = parsedIds.filter(
//         (publicId) => !existingIds.includes(publicId)
//       );

//       if (invalidIds.length > 0) {
//         await cleanupNewImages();

//         return res.status(400).json({
//           success: false,
//           message: "One or more keepImageIds are invalid.",
//         });
//       }

//       keepImageIds = parsedIds;
//     }

//     const keptImages = oldImages.filter((image) =>
//       keepImageIds.includes(image.publicId)
//     );

//     const removedImages = oldImages.filter(
//       (image) => !keepImageIds.includes(image.publicId)
//     );

//     // Do not remove old images without a Cloudinary public ID
//     if (removedImages.some((image) => !image.publicId)) {
//       await cleanupNewImages();

//       return res.status(409).json({
//         success: false,
//         message: "Some existing images are missing Cloudinary public IDs.",
//       });
//     }

//     // Keep selected old images and append new uploads
//     property.images = [...keptImages, ...uploadedImages];

//     // Save MongoDB first
//     await property.save();
//     savedToDatabase = true;

//     // Delete removed images only after successful save
//     const cleanupResults = await Promise.allSettled(
//       removedImages.map((image) =>
//         cloudinary.uploader.destroy(image.publicId, {
//           resource_type: "image",
//           type: "upload",
//           invalidate: true,
//         })
//       )
//     );

//     const failedCleanup = cleanupResults.filter(
//       (result) => result.status === "rejected"
//     );

//     const updatedProperty = await Property.findById(id).populate(
//       "agent",
//       "firstName lastName email profileImage"
//     );

//     return res.status(200).json({
//       success: true,
//       message: failedCleanup.length
//         ? "Property updated, but some old images could not be deleted."
//         : "Property updated successfully.",
//       cleanupWarning: failedCleanup.length > 0,
//       failedImageDeletions: failedCleanup.length,
//       property: updatedProperty,
//     });
//   } catch (error) {
//     console.error("UPDATE PROPERTY ERROR:", error);

//     // Never delete new images after MongoDB has saved them
//     if (!savedToDatabase) {
//       await cleanupNewImages();
//     }

//     return res.status(500).json({
//       success: false,
//       message: error.message || "Unable to update property.",
//     });
//   }
// };

const updateProperty = async (req, res) => {
  const uploadedImages = req.uploadedImages || [];
  let savedToDatabase = false;

  const cleanupNewImages = async () => {
    const validImages = uploadedImages.filter((image) => image.publicId);

    return Promise.allSettled(
      validImages.map((image) =>
        cloudinary.uploader.destroy(image.publicId, {
          resource_type: "image",
          type: "upload",
          invalidate: true,
        })
      )
    );
  };

  // Parse JSON fields received through FormData
  const parseJsonField = (value, fieldName) => {
    if (typeof value !== "string") return value;

    try {
      return JSON.parse(value);
    } catch {
      throw new Error(`${fieldName} must contain valid JSON.`);
    }
  };

  try {
    const { id } = req.params;

    // Validate property ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      await cleanupNewImages();

      return res.status(400).json({
        success: false,
        message: "Invalid property ID",
      });
    }

    const property = await Property.findById(id);

    if (!property) {
      await cleanupNewImages();

      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    // Validate newly uploaded images
    if (uploadedImages.some((image) => !image.publicId)) {
      await cleanupNewImages();

      return res.status(400).json({
        success: false,
        message: "An uploaded image is missing its Cloudinary public ID.",
      });
    }

    // Parse complex fields before assigning them to Mongoose
    let parsedLocation;
    let parsedAmenities;

    try {
      if (req.body.location !== undefined) {
        parsedLocation = parseJsonField(req.body.location, "location");

        if (
          !parsedLocation ||
          typeof parsedLocation !== "object" ||
          Array.isArray(parsedLocation)
        ) {
          throw new Error("location must be a valid object.");
        }
      }

      // if (req.body.amenities !== undefined) {
      //   parsedAmenities = parseJsonField(req.body.amenities, "amenities");

      //   if (!Array.isArray(parsedAmenities)) {
      //     throw new Error("amenities must be an array.");
      //   }
      // }
      if (req.body.amenities !== undefined) {
        const rawAmenities = req.body.amenities;

        if (Array.isArray(rawAmenities)) {
          parsedAmenities = rawAmenities;
        } else if (typeof rawAmenities === "string") {
          try {
            const parsed = JSON.parse(rawAmenities);

            parsedAmenities = Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            // Handle a single amenity sent as a normal string
            parsedAmenities = [rawAmenities];
          }
        } else {
          throw new Error("amenities must be an array.");
        }

        parsedAmenities = parsedAmenities
          .filter((item) => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    } catch (error) {
      await cleanupNewImages();

      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    const allowedFields = [
      "title",
      "description",
      "propertyType",
      "purpose",
      "price",
      "currency",
      "bedrooms",
      "bathrooms",
      "area",
      "areaUnit",
      "status",
      "featured",
      "approved",
    ];

    // Update regular fields
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        property[field] = req.body[field];
      }
    });

    // Update complex fields
    if (parsedLocation !== undefined) {
      property.location = parsedLocation;
    }

    if (parsedAmenities !== undefined) {
      property.amenities = parsedAmenities;
    }

    const oldImages = property.images || [];

    // Keep all existing images by default
    let keepImageIds = oldImages.map((image) => image.publicId).filter(Boolean);

    // Optional list of images to keep
    if (req.body.keepImageIds !== undefined) {
      let parsedIds = req.body.keepImageIds;

      if (typeof parsedIds === "string") {
        try {
          parsedIds = JSON.parse(parsedIds);
        } catch {
          await cleanupNewImages();

          return res.status(400).json({
            success: false,
            message: "keepImageIds must contain valid JSON.",
          });
        }
      }

      if (
        !Array.isArray(parsedIds) ||
        !parsedIds.every((item) => typeof item === "string")
      ) {
        await cleanupNewImages();

        return res.status(400).json({
          success: false,
          message: "keepImageIds must be an array of public IDs.",
        });
      }

      const existingIds = oldImages
        .map((image) => image.publicId)
        .filter(Boolean);

      const invalidIds = parsedIds.filter(
        (publicId) => !existingIds.includes(publicId)
      );

      if (invalidIds.length > 0) {
        await cleanupNewImages();

        return res.status(400).json({
          success: false,
          message: "One or more keepImageIds are invalid.",
        });
      }

      keepImageIds = parsedIds;
    }

    const keptImages = oldImages.filter((image) =>
      keepImageIds.includes(image.publicId)
    );

    const removedImages = oldImages.filter(
      (image) => !keepImageIds.includes(image.publicId)
    );

    // Do not remove old images without a Cloudinary public ID
    if (removedImages.some((image) => !image.publicId)) {
      await cleanupNewImages();

      return res.status(409).json({
        success: false,
        message: "Some existing images are missing Cloudinary public IDs.",
      });
    }

    // Keep selected old images and append new uploads
    property.images = [...keptImages, ...uploadedImages];

    // Save MongoDB first
    await property.save();
    savedToDatabase = true;

    // Delete removed images only after successful save
    const cleanupResults = await Promise.allSettled(
      removedImages.map((image) =>
        cloudinary.uploader.destroy(image.publicId, {
          resource_type: "image",
          type: "upload",
          invalidate: true,
        })
      )
    );

    const failedCleanup = cleanupResults.filter(
      (result) => result.status === "rejected"
    );

    const updatedProperty = await Property.findById(id).populate(
      "agent",
      "firstName lastName email profileImage"
    );

    return res.status(200).json({
      success: true,
      message: failedCleanup.length
        ? "Property updated, but some old images could not be deleted."
        : "Property updated successfully.",
      cleanupWarning: failedCleanup.length > 0,
      failedImageDeletions: failedCleanup.length,
      property: updatedProperty,
    });
  } catch (error) {
    console.error("UPDATE PROPERTY ERROR:", error);

    // Never delete new images after MongoDB has saved them
    if (!savedToDatabase) {
      await cleanupNewImages();
    }

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to update property.",
    });
  }
};

// ===============================
// DELETE PROPERTY
// ===============================

const deleteProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID",
      });
    }

    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    await property.deleteOne();

    res.status(200).json({
      success: true,
      message: "Property deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getProperties,
  getProperty,
  createProperty,
  updateProperty,
  deleteProperty,
  viewProperty,
};
