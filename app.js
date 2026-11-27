try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== "ENOENT") throw err; // .env is optional
}

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const session = require("express-session");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");

const User = require("./models/user.js");
const listingRouter = require("./routes/listing.js");
const bookingRouter = require("./routes/booking.js");
const userRouter = require("./routes/user.js");
const ExpressError = require("./utils/ExpressError.js");
const constants = require("./utils/constants.js");
const dates = require("./utils/dates.js");
const { uploadsEnabled } = require("./cloudConfig.js");

const PORT = process.env.PORT || 1234;
const MONGO_URL = process.env.MONGO_URL || "mongodb://127.0.0.1:27017/Journey_Weaver";
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production");
}

app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.static(path.join(__dirname, "public")));

if (isProduction) app.set("trust proxy", 1);

app.use(session({
    secret: process.env.SESSION_SECRET || "dev_only_secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
        httpOnly: true,
        sameSite: "lax", // blocks cross-site form posts
        secure: isProduction,
    },
}));
app.use(flash());

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

Object.assign(app.locals, {
    categories: constants.CATEGORIES,
    placeholder: constants.DEFAULT_IMAGE,
    maxNights: constants.MAX_NIGHTS,
    formatDate: dates.format,
    money: (value) => `₹${value.toLocaleString("en-IN")}`,
    uploadsEnabled,
});

app.use((req, res, next) => {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currUser = req.user;
    res.locals.currentUrl = req.originalUrl;
    next();
});

app.get("/", (req, res) => res.redirect("/journeys"));
app.use("/journeys", listingRouter);
app.use("/bookings", bookingRouter);
app.use("/", userRouter);

app.use((req, res, next) => next(new ExpressError(404, "Page not found")));

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.statusCode || err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).render("error", {
        title: "Something went wrong",
        status,
        message: status >= 500 ? "Something went wrong on our side." : err.message,
    });
});

async function main() {
    await mongoose.connect(MONGO_URL);
    console.log("Connected to DB");
    app.listen(PORT, () => console.log(`Server is listening on http://localhost:${PORT}`));
}

if (require.main === module) {
    main().catch((err) => {
        console.error("Could not start:", err.message);
        process.exit(1);
    });
}

module.exports = app;
