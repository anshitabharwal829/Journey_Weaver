const mongoose = require("mongoose");

// One document per reserved night. The unique index makes double booking impossible,
// even when two requests arrive at the same moment.
const bookedNightSchema = new mongoose.Schema({
    listing: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true },
    night: { type: Date, required: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
});

bookedNightSchema.index({ listing: 1, night: 1 }, { unique: true });

module.exports = mongoose.model("BookedNight", bookedNightSchema);
