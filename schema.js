const Joi = require("joi");
const { CATEGORIES, MAX_NIGHTS } = require("./utils/constants.js");
const { toDate, today, nightsBetween } = require("./utils/dates.js");

module.exports.listingSchema = Joi.object({
    listing: Joi.object({
        title: Joi.string().trim().max(100).required(),
        description: Joi.string().trim().max(2000).required(),
        price: Joi.number().required().min(0).max(10000000),
        image: Joi.object({
            // Left blank to use the default picture (new) or keep the current one (edit).
            url: Joi.alternatives()
                .try(Joi.string().uri({ scheme: ["http", "https"] }), Joi.string().pattern(/^\/images\/[\w.-]+$/))
                .allow("")
                .messages({ "alternatives.match": "Image URL must start with http:// or https://" }),
        }),
        location: Joi.string().trim().max(100).required(),
        country: Joi.string().trim().max(60).required(),
        category: Joi.string().valid(...CATEGORIES).required(),
    }).required(),
});

module.exports.reviewSchema = Joi.object({
    review: Joi.object({
        rating: Joi.number().integer().required().min(1).max(10),
        comment: Joi.string().trim().max(1000).required(),
    }).required(),
});

module.exports.signupSchema = Joi.object({
    username: Joi.string().trim().alphanum().min(3).max(30).required(),
    email: Joi.string().trim().email({ tlds: { allow: false } }).required(),
    password: Joi.string().min(8).max(128).required(),
});

// Rejects non-string values so query operators can't be smuggled into the login lookup.
module.exports.loginSchema = Joi.object({
    username: Joi.string().required(),
    password: Joi.string().required(),
});

const day = Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .custom((value, helpers) => {
        const date = toDate(value);
        // Round-trip check catches impossible dates such as 31 February.
        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
            return helpers.message("Please enter a valid date");
        }
        return value;
    })
    .messages({ "string.pattern.base": "Please enter a valid date" });

module.exports.bookingSchema = Joi.object({
    booking: Joi.object({ checkIn: day, checkOut: day })
        .required()
        .custom((value, helpers) => {
            const checkIn = toDate(value.checkIn);
            const checkOut = toDate(value.checkOut);
            if (checkIn < today()) return helpers.message("Check-in cannot be in the past");
            const nights = nightsBetween(checkIn, checkOut);
            if (nights < 1) return helpers.message("Check-out must be after check-in");
            if (nights > MAX_NIGHTS) return helpers.message(`Stays are limited to ${MAX_NIGHTS} nights`);
            if (nightsBetween(today(), checkIn) > 365) return helpers.message("Bookings open one year ahead");
            return value;
        }),
});
