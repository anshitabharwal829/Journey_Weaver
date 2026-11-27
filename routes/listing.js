const express = require("express");
const router = express.Router();
const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const Booking = require("../models/booking.js");
const BookedNight = require("../models/bookedNight.js");
const User = require("../models/user.js");
const wrapAsync = require("../utils/wrapAsync.js");
const ExpressError = require("../utils/ExpressError.js");
const { CATEGORIES, DEFAULT_IMAGE, PAGE_SIZE } = require("../utils/constants.js");
const { today, toText, nightsOf } = require("../utils/dates.js");
const { parseUpload, uploadImage, deleteImage } = require("../cloudConfig.js");
const {
    isLoggedIn, isOwner, loadListing, checkId, validateListing, validateReview,
    isReviewAuthor, validateBooking, safePath,
} = require("../middleware.js");

router.param("id", checkId);
router.param("reviewId", checkId);

const SORTS = {
    newest: { createdAt: -1, _id: -1 },
    price_asc: { price: 1, _id: 1 },
    price_desc: { price: -1, _id: 1 },
};

const text = (value) => (typeof value === "string" ? value.trim().slice(0, 100) : "");
const amount = (value) => {
    const number = Number(text(value) || NaN);
    return Number.isFinite(number) && number >= 0 ? number : null;
};

// Index with search, filters, sorting and pagination
router.get("/", wrapAsync(async (req, res) => {
    const filters = {
        q: text(req.query.q),
        category: CATEGORIES.includes(req.query.category) ? req.query.category : "",
        min: amount(req.query.min),
        max: amount(req.query.max),
        sort: Object.hasOwn(SORTS, text(req.query.sort)) ? text(req.query.sort) : "newest",
    };

    const query = {};
    if (filters.q) {
        const pattern = new RegExp(filters.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        query.$or = [{ title: pattern }, { location: pattern }, { country: pattern }];
    }
    if (filters.category) query.category = filters.category;
    if (filters.min !== null || filters.max !== null) {
        query.price = {};
        if (filters.min !== null) query.price.$gte = filters.min;
        if (filters.max !== null) query.price.$lte = filters.max;
    }

    const total = await Listing.countDocuments(query);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(pages, Math.max(1, parseInt(text(req.query.page), 10) || 1));
    const allListings = await Listing.find(query)
        .sort(SORTS[filters.sort])
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE);

    // Query string that keeps the current filters when changing page.
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value !== "" && value !== null) params.set(key, value);
    }

    res.render("listings/index", {
        title: "Explore stays", allListings, filters, total, page, pages, params: params.toString(),
    });
}));

router.get("/new", isLoggedIn, (req, res) => {
    res.render("listings/form", { title: "Add a listing", listing: null });
});

router.post("/", isLoggedIn, parseUpload, validateListing, wrapAsync(async (req, res) => {
    const data = req.body.listing;
    let image = { url: data.image?.url || DEFAULT_IMAGE };
    if (req.file) image = await uploadImage(req.file);

    const listing = await Listing.create({ ...data, image, owner: req.user._id });
    req.flash("success", "Listing created!");
    res.redirect(`/journeys/${listing._id}`);
}));

router.get("/:id", loadListing, wrapAsync(async (req, res) => {
    const listing = await req.listing.populate([
        { path: "owner", select: "username" },
        { path: "reviews", populate: { path: "author", select: "username" } },
    ]);
    const booked = await BookedNight.find({ listing: listing._id, night: { $gte: today() } }).sort({ night: 1 });
    const average = listing.reviews.length
        ? listing.reviews.reduce((sum, r) => sum + r.rating, 0) / listing.reviews.length
        : null;

    res.render("listings/show", {
        title: listing.title,
        listing,
        average,
        bookedRanges: toRanges(booked.map((b) => b.night)),
        minDate: toText(today()),
    });
}));

// Collapses consecutive booked nights into { from, to } ranges for display.
function toRanges(nights) {
    const ranges = [];
    for (const night of nights) {
        const last = ranges.at(-1);
        if (last && night - last.to === 24 * 60 * 60 * 1000) last.to = night;
        else ranges.push({ from: night, to: night });
    }
    return ranges;
}

router.get("/:id/edit", isLoggedIn, loadListing, isOwner, (req, res) => {
    res.render("listings/form", { title: "Edit listing", listing: req.listing });
});

// Ownership is checked before the upload is read.
router.put("/:id", isLoggedIn, loadListing, isOwner, parseUpload, validateListing, wrapAsync(async (req, res) => {
    const { image: submitted, ...fields } = req.body.listing;
    const listing = req.listing;
    const oldFilename = listing.image?.filename;
    listing.set(fields);

    if (req.file) {
        listing.image = await uploadImage(req.file);
    } else if (submitted?.url && submitted.url !== listing.image?.url) {
        listing.image = { url: submitted.url };
    }

    await listing.save();
    if (oldFilename && oldFilename !== listing.image?.filename) await deleteImage(oldFilename);
    req.flash("success", "Listing updated!");
    res.redirect(`/journeys/${listing._id}`);
}));

router.delete("/:id", isLoggedIn, loadListing, isOwner, wrapAsync(async (req, res) => {
    const { _id, reviews, image } = req.listing;

    if (await Booking.exists({ listing: _id, status: "confirmed", checkOut: { $gt: today() } })) {
        req.flash("error", "This listing has upcoming bookings, so it can't be deleted yet");
        return res.redirect(`/journeys/${_id}`);
    }

    await Promise.all([
        Review.deleteMany({ _id: { $in: reviews } }),
        Booking.deleteMany({ listing: _id }),
        BookedNight.deleteMany({ listing: _id }),
        User.updateMany({ wishlist: _id }, { $pull: { wishlist: _id } }),
    ]);
    await req.listing.deleteOne();
    await deleteImage(image?.filename);

    req.flash("success", "Listing deleted");
    res.redirect("/journeys");
}));

// Wishlist toggle
router.post("/:id/wishlist", isLoggedIn, loadListing, wrapAsync(async (req, res) => {
    const { _id } = req.listing;
    const saved = req.user.wishlist.some((id) => id.equals(_id));
    await User.updateOne(
        { _id: req.user._id },
        saved ? { $pull: { wishlist: _id } } : { $addToSet: { wishlist: _id } }
    );
    req.flash("success", saved ? "Removed from your wishlist" : "Saved to your wishlist");
    res.redirect(safePath(req.body?.returnTo, `/journeys/${_id}`));
}));

// Reviews
router.post("/:id/reviews", isLoggedIn, loadListing, validateReview, wrapAsync(async (req, res) => {
    const listing = req.listing;
    if (listing.owner?.equals(req.user._id)) {
        throw new ExpressError(403, "You can't review your own listing");
    }
    const review = await Review.create({ ...req.body.review, author: req.user._id, listing: listing._id });
    await Listing.updateOne({ _id: listing._id }, { $push: { reviews: review._id } });
    req.flash("success", "Review added!");
    res.redirect(`/journeys/${listing._id}`);
}));

router.delete("/:id/reviews/:reviewId", isLoggedIn, loadListing, isReviewAuthor, wrapAsync(async (req, res) => {
    const { id, reviewId } = req.params;
    await Listing.updateOne({ _id: id }, { $pull: { reviews: reviewId } });
    await Review.findByIdAndDelete(reviewId);
    req.flash("success", "Review deleted");
    res.redirect(`/journeys/${id}`);
}));

// Create a booking
router.post("/:id/bookings", isLoggedIn, loadListing, validateBooking, wrapAsync(async (req, res) => {
    const listing = req.listing;
    if (listing.owner?.equals(req.user._id)) {
        throw new ExpressError(403, "You can't book your own listing");
    }

    const checkIn = new Date(req.body.booking.checkIn);
    const checkOut = new Date(req.body.booking.checkOut);
    const nights = nightsOf(checkIn, checkOut);
    const booking = new Booking({
        listing: listing._id,
        guest: req.user._id,
        checkIn,
        checkOut,
        totalPrice: nights.length * listing.price,
    });

    // Reserve the nights first; the unique index rejects any that are already taken.
    try {
        await BookedNight.insertMany(nights.map((night) => ({ listing: listing._id, night, booking: booking._id })));
        await booking.save();
    } catch (err) {
        await BookedNight.deleteMany({ booking: booking._id });
        if (err.code !== 11000) throw err;
        req.flash("error", "Some of those nights are already booked. Please pick other dates.");
        return res.redirect(`/journeys/${listing._id}`);
    }

    req.flash("success", "Your stay is booked!");
    res.redirect("/bookings");
}));

module.exports = router;
