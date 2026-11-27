const mongoose = require("mongoose");
const Listing = require("./models/listing.js");
const Review = require("./models/review.js");
const ExpressError = require("./utils/ExpressError.js");
const wrapAsync = require("./utils/wrapAsync.js");
const schemas = require("./schema.js");

// Only allow redirects to paths on this site.
const safePath = (value, fallback) =>
    typeof value === "string" && /^\/(?![/\\])[\w\-./?=&%+]*$/.test(value) ? value : fallback;
module.exports.safePath = safePath;

module.exports.isLoggedIn = (req, res, next) => {
    if (!req.isAuthenticated()) {
        // A form submission can't be replayed after login, so send those back to the listing page.
        const listingPage = req.originalUrl.match(/^\/journeys\/[a-f\d]{24}/i);
        req.session.redirectUrl =
            req.method === "GET" ? req.originalUrl : listingPage ? listingPage[0] : "/journeys";
        req.flash("error", "Please log in to continue");
        return res.redirect("/login");
    }
    next();
};

module.exports.saveRedirectUrl = (req, res, next) => {
    if (req.session.redirectUrl) {
        res.locals.redirectUrl = req.session.redirectUrl;
    }
    next();
};

// Turns malformed ids into a 404 instead of a database cast error.
module.exports.checkId = (req, res, next, id) => {
    next(mongoose.isValidObjectId(id) ? undefined : new ExpressError(404, "Page not found"));
};

module.exports.loadListing = wrapAsync(async (req, res, next) => {
    const listing = await Listing.findById(req.params.id);
    if (!listing) throw new ExpressError(404, "Listing not found");
    req.listing = listing;
    next();
});

// Use after loadListing.
module.exports.isOwner = (req, res, next) => {
    if (!req.listing.owner || !req.listing.owner.equals(req.user._id)) {
        throw new ExpressError(403, "Only the owner of this listing can do that");
    }
    next();
};

module.exports.isReviewAuthor = wrapAsync(async (req, res, next) => {
    const review = await Review.findById(req.params.reviewId);
    if (!review || !req.listing.reviews.some((id) => id.equals(review._id))) {
        throw new ExpressError(404, "Review not found");
    }
    if (!review.author || !review.author.equals(req.user._id)) {
        throw new ExpressError(403, "You can only delete your own reviews");
    }
    next();
});

const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body || {});
    if (error) {
        throw new ExpressError(400, error.details.map((el) => el.message).join(", "));
    }
    req.body = value;
    next();
};

module.exports.validateListing = validate(schemas.listingSchema);
module.exports.validateReview = validate(schemas.reviewSchema);
module.exports.validateSignup = validate(schemas.signupSchema);
module.exports.validateLogin = validate(schemas.loginSchema);
module.exports.validateBooking = validate(schemas.bookingSchema);
