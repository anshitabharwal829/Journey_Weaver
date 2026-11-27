const mongoose = require("mongoose");
const { CATEGORIES, DEFAULT_IMAGE } = require("../utils/constants.js");

const listingSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true },
        description: { type: String, required: true, trim: true },
        image: {
            url: { type: String, default: DEFAULT_IMAGE },
            filename: String,
        },
        price: { type: Number, required: true, min: 0 },
        location: { type: String, required: true, trim: true },
        country: { type: String, required: true, trim: true },
        category: { type: String, enum: CATEGORIES, default: "Other" },
        owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        reviews: [{ type: mongoose.Schema.Types.ObjectId, ref: "Review" }],
    },
    { timestamps: true }
);

module.exports = mongoose.model("Listing", listingSchema);
