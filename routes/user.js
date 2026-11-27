const express = require("express");
const router = express.Router();
const passport = require("passport");
const User = require("../models/user.js");
const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const Booking = require("../models/booking.js");
const wrapAsync = require("../utils/wrapAsync.js");
const { today } = require("../utils/dates.js");
const { isLoggedIn, saveRedirectUrl, validateSignup, validateLogin, safePath } = require("../middleware.js");

router.get("/signup", (req, res) => {
    res.render("users/signup", { title: "Sign up" });
});

router.post("/signup", saveRedirectUrl, validateSignup, wrapAsync(async (req, res, next) => {
    const { username, email, password } = req.body;
    let user;
    try {
        user = await User.register(new User({ username, email }), password);
    } catch (err) {
        if (err.name !== "UserExistsError" && err.code !== 11000) throw err;
        req.flash("error", "That username is already taken");
        return res.redirect("/signup");
    }
    req.login(user, (err) => {
        if (err) return next(err);
        req.flash("success", `Welcome to Journey Weaver, ${user.username}!`);
        res.redirect(safePath(res.locals.redirectUrl, "/journeys"));
    });
}));

router.get("/login", (req, res) => {
    res.render("users/login", { title: "Log in" });
});

router.post(
    "/login",
    saveRedirectUrl,
    validateLogin,
    passport.authenticate("local", { failureRedirect: "/login", failureFlash: true }),
    (req, res) => {
        req.flash("success", "Welcome back!");
        res.redirect(safePath(res.locals.redirectUrl, "/journeys"));
    }
);

router.post("/logout", (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        req.flash("success", "You are logged out");
        res.redirect("/journeys");
    });
});

router.get("/wishlist", isLoggedIn, wrapAsync(async (req, res) => {
    const user = await User.findById(req.user._id).populate("wishlist");
    res.render("users/wishlist", { title: "My wishlist", listings: user.wishlist });
}));

router.get("/profile", isLoggedIn, wrapAsync(async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id }).sort({ createdAt: -1 });
    const [myReviews, reservations] = await Promise.all([
        Review.find({ author: req.user._id }).sort({ createdAt: -1 }).populate("listing", "title"),
        Booking.find({
            listing: { $in: myListings.map((l) => l._id) },
            status: "confirmed",
            checkOut: { $gte: today() },
        })
            .sort({ checkIn: 1 })
            .populate("listing", "title")
            .populate("guest", "username email"),
    ]);
    res.render("users/profile", { title: "My profile", myListings, myReviews, reservations });
}));

module.exports = router;
