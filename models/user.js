const mongoose = require("mongoose");
const passportLocalMongoose = require("passport-local-mongoose");

const userSchema = new mongoose.Schema(
    {
        email: { type: String, required: true, trim: true, lowercase: true },
        wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "Listing" }],
    },
    { timestamps: true }
);

// Adds username, password hashing and authenticate/serialize helpers.
userSchema.plugin(passportLocalMongoose);

module.exports = mongoose.model("User", userSchema);
