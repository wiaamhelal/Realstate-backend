const express = require("express");
const { uploadPropertyImages } = require("../middlewares/uploadMiddleware");
const {
  getProperties,
  getProperty,
  createProperty,
  updateProperty,
  deleteProperty,
  viewProperty,
} = require("../controllers/propertyControler");
const {
  cloudinaryUploadMiddleware,
} = require("../middlewares/cloudinaryUploadMiddleware");

// const { protect } = require("../middlewares/authMiddleware");
const { protect, authorize } = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/:id/view", viewProperty);

router.route("/").get(getProperties);
router.route("/:id").get(getProperty);

// Protected routes
// router
//   .route("/")
//   .post(
//     protect,
//     uploadPropertyImages,
//     cloudinaryUploadMiddleware,
//     createProperty
//   );
router
  .route("/")
  .post(
    protect,
    authorize("agent"),
    uploadPropertyImages,
    cloudinaryUploadMiddleware,
    createProperty
  );

router
  .route("/:id")
  .patch(
    protect,
    authorize("admin"),
    uploadPropertyImages,
    cloudinaryUploadMiddleware,
    updateProperty
  );
// .delete(protect, authorize("admin"), deleteProperty);

module.exports = router;
