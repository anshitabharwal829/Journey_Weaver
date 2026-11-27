const cloudinary = require("cloudinary").v2;
const multer = require("multer");
const ExpressError = require("./utils/ExpressError.js");

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
const uploadsEnabled = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);

if (uploadsEnabled) {
    cloudinary.config({
        cloud_name: CLOUDINARY_CLOUD_NAME,
        api_key: CLOUDINARY_API_KEY,
        api_secret: CLOUDINARY_API_SECRET,
    });
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Files stay in memory until the form has passed validation, so bad requests never reach Cloudinary.
const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
        if (!uploadsEnabled) return cb(new ExpressError(400, "Photo uploads are not configured"));
        if (!IMAGE_TYPES.includes(file.mimetype)) {
            return cb(new ExpressError(400, "Only JPG, PNG or WebP images are allowed"));
        }
        cb(null, true);
    },
}).single("photo");

const parseUpload = (req, res, next) => {
    parser(req, res, (err) => {
        if (err instanceof multer.MulterError) return next(new ExpressError(400, `Upload failed: ${err.message}`));
        next(err);
    });
};

const uploadImage = (file) =>
    new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder: "journey_weaver", resource_type: "image" },
            (err, result) => (err ? reject(err) : resolve({ url: result.secure_url, filename: result.public_id }))
        );
        stream.end(file.buffer);
    });

// Best effort: a failed cleanup should not fail the user's request.
const deleteImage = async (filename) => {
    if (!uploadsEnabled || !filename || !filename.startsWith("journey_weaver/")) return;
    try {
        await cloudinary.uploader.destroy(filename);
    } catch (err) {
        console.error("Could not delete image", filename, err.message);
    }
};

module.exports = { uploadsEnabled, parseUpload, uploadImage, deleteImage };
