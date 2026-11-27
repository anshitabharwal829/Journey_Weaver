const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
    {
        rating: { type: Number, required: true, min: 1, max: 10 },
        comment: { type: String, required: true, trim: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        listing: { type: mongoose.Schema.Types.ObjectId, ref: "Listing" },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Review", reviewSchema);
