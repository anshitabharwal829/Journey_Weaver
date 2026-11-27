const express = require("express");
const router = express.Router();
const Booking = require("../models/booking.js");
const BookedNight = require("../models/bookedNight.js");
const wrapAsync = require("../utils/wrapAsync.js");
const ExpressError = require("../utils/ExpressError.js");
const { today } = require("../utils/dates.js");
const { isLoggedIn, checkId } = require("../middleware.js");

router.param("bookingId", checkId);

// My Trips
router.get("/", isLoggedIn, wrapAsync(async (req, res) => {
    const bookings = await Booking.find({ guest: req.user._id }).sort({ checkIn: -1 }).populate("listing");
    res.render("bookings/index", { title: "My trips", bookings, today: today() });
}));

// Cancel an upcoming booking
router.delete("/:bookingId", isLoggedIn, wrapAsync(async (req, res) => {
    const booking = await Booking.findOne({ _id: req.params.bookingId, guest: req.user._id });
    if (!booking) throw new ExpressError(404, "Booking not found");

    if (booking.status !== "confirmed" || booking.checkIn <= today()) {
        req.flash("error", "Only upcoming bookings can be cancelled");
        return res.redirect("/bookings");
    }

    booking.status = "cancelled";
    await booking.save();
    await BookedNight.deleteMany({ booking: booking._id });
    req.flash("success", "Booking cancelled");
    res.redirect("/bookings");
}));

module.exports = router;
