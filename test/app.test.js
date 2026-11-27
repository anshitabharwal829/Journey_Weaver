// End-to-end tests. They need a running MongoDB and use (then drop) a throwaway database.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const app = require("../app.js");
const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const Booking = require("../models/booking.js");
const BookedNight = require("../models/bookedNight.js");
const User = require("../models/user.js");
const { today, toText, DAY } = require("../utils/dates.js");

const MONGO_URL = process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017";
const DB_NAME = `journey_weaver_test_${process.pid}`;
let server, base;

before(async () => {
    await mongoose.connect(MONGO_URL, { dbName: DB_NAME, serverSelectionTimeoutMS: 3000 });
    await Promise.all([User.init(), BookedNight.init()]);
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

// A minimal browser: keeps cookies and doesn't follow redirects.
function client() {
    let cookie = "";
    const send = async (method, path, body) => {
        const res = await fetch(base + path, {
            method,
            redirect: "manual",
            headers: {
                cookie,
                ...(body && { "content-type": "application/x-www-form-urlencoded" }),
            },
            body: body && new URLSearchParams(body).toString(),
        });
        const set = res.headers.get("set-cookie");
        if (set) cookie = set.split(";")[0];
        return { status: res.status, location: res.headers.get("location"), text: await res.text() };
    };
    return { get: (p) => send("GET", p), post: (p, b = {}) => send("POST", p, b) };
}

const day = (offset) => toText(new Date(today().getTime() + offset * DAY));
const stay = (from, to) => ({ "booking[checkIn]": day(from), "booking[checkOut]": day(to) });
const listingForm = (overrides = {}) => ({
    "listing[title]": "Sea Hut",
    "listing[description]": "By the sea",
    "listing[price]": "1000",
    "listing[location]": "Goa",
    "listing[country]": "India",
    "listing[category]": "Beach",
    "listing[image][url]": "",
    ...overrides,
});

const host = client();
const guest = client();
const anon = client();
let id;

const signup = (who, username) =>
    who.post("/signup", { username, email: `${username}@example.com`, password: "password123" });

test("signup, login and logout", async () => {
    assert.equal((await signup(host, "hosty")).location, "/journeys");
    assert.equal((await signup(guest, "guesty")).location, "/journeys");
    assert.equal((await signup(client(), "hosty")).location, "/signup");

    const again = client();
    assert.equal((await again.post("/login", { username: "hosty", password: "wrong" })).location, "/login");
    assert.equal((await again.post("/login", { username: "hosty", password: "password123" })).location, "/journeys");
    await again.post("/logout");
    assert.equal((await again.get("/profile")).location, "/login");
    assert.equal((await client().post("/login", { "username[$ne]": "x", password: "y" })).status, 400);
});

test("login returns you to the page you wanted", async () => {
    const user = client();
    await user.get("/bookings");
    const res = await user.post("/login", { username: "guesty", password: "password123" });
    assert.equal(res.location, "/bookings");
});

test("creating and validating listings", async () => {
    assert.equal((await anon.post("/journeys", listingForm())).location, "/login");
    assert.equal((await host.post("/journeys", listingForm({ "listing[price]": "-1" }))).status, 400);
    assert.equal((await host.post("/journeys", listingForm({ "listing[image][url]": "javascript:alert(1)" }))).status, 400);

    const res = await host.post("/journeys", listingForm());
    assert.match(res.location, /^\/journeys\/[a-f\d]{24}$/);
    id = res.location.split("/")[2];

    for (const who of [anon, host, guest]) assert.equal((await who.get(`/journeys/${id}`)).status, 200);
    assert.equal((await host.get("/journeys/new")).status, 200);
    assert.equal((await host.get(`/journeys/${id}/edit`)).status, 200);
});

test("only the owner can change a listing", async () => {
    assert.equal((await guest.get(`/journeys/${id}/edit`)).status, 403);
    assert.equal((await guest.post(`/journeys/${id}?_method=PUT`, listingForm())).status, 403);
    assert.equal((await guest.post(`/journeys/${id}?_method=DELETE`)).status, 403);

    await host.post(`/journeys/${id}?_method=PUT`, listingForm({ "listing[title]": "Sea Villa" }));
    const listing = await Listing.findById(id);
    assert.equal(listing.title, "Sea Villa");
    assert.equal(listing.image.url, "/images/placeholder.svg");
});

test("search, filters and pagination", async () => {
    assert.match((await anon.get("/journeys?q=goa&category=Beach&min=500&max=1500")).text, /Sea Villa/);
    assert.match((await anon.get("/journeys?q=nowhere")).text, /0 stays found/);
    assert.match((await anon.get("/journeys?min=5000")).text, /0 stays found/);
    assert.equal((await anon.get("/journeys?q=(&sort=__proto__&page=-9&min=abc&q=a")).status, 200);
    assert.equal((await anon.get("/journeys?page=999")).status, 200);
});

test("reviews are limited to their author", async () => {
    await guest.post(`/journeys/${id}/reviews`, { "review[rating]": "9", "review[comment]": "<script>x</script>" });
    const review = await Review.findOne();
    assert.ok(review);
    const page = (await anon.get(`/journeys/${id}`)).text;
    assert.ok(page.includes("&lt;script&gt;x"));

    assert.equal((await host.post(`/journeys/${id}/reviews/${review._id}?_method=DELETE`)).status, 403);
    assert.equal((await host.post(`/journeys/${id}/reviews`, { "review[rating]": "10", "review[comment]": "mine" })).status, 403);
    await guest.post(`/journeys/${id}/reviews/${review._id}?_method=DELETE`);
    assert.equal(await Review.countDocuments(), 0);
});

test("bookings block overlaps and can be cancelled", async () => {
    assert.equal((await host.post(`/journeys/${id}/bookings`, stay(5, 8))).status, 403);
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(-2, 1))).status, 400);
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(8, 8))).status, 400);
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(1, 60))).status, 400);

    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(5, 8))).location, "/bookings");
    const booking = await Booking.findOne();
    assert.equal(booking.totalPrice, 3000);

    // Overlapping is refused; starting on the check-out day is fine.
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(7, 9))).location, `/journeys/${id}`);
    assert.equal(await Booking.countDocuments(), 1);
    assert.equal(await BookedNight.countDocuments(), 3);
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(8, 9))).location, "/bookings");

    // Two simultaneous requests for the same dates: exactly one wins.
    await Promise.all([1, 2].map(() => guest.post(`/journeys/${id}/bookings`, stay(20, 23))));
    assert.equal(await Booking.countDocuments({ checkIn: new Date(day(20)) }), 1);

    assert.match((await guest.get("/bookings")).text, /Sea Villa/);
    assert.match((await host.get("/profile")).text, /Guest: guesty/);

    // A listing with upcoming stays can't be deleted.
    await host.post(`/journeys/${id}?_method=DELETE`);
    assert.ok(await Listing.findById(id));

    assert.equal((await host.post(`/bookings/${booking._id}?_method=DELETE`)).status, 404);
    await guest.post(`/bookings/${booking._id}?_method=DELETE`);
    assert.equal((await Booking.findById(booking._id)).status, "cancelled");
    assert.equal((await guest.post(`/journeys/${id}/bookings`, stay(5, 8))).location, "/bookings");
});

test("wishlist toggles and ignores off-site return addresses", async () => {
    const res = await guest.post(`/journeys/${id}/wishlist`, { returnTo: "//evil.example" });
    assert.equal(res.location, `/journeys/${id}`);
    assert.match((await guest.get("/wishlist")).text, /Sea Villa/);
    await guest.post(`/journeys/${id}/wishlist`);
    assert.doesNotMatch((await guest.get("/wishlist")).text, /Sea Villa/);
});

test("deleting a listing cleans up related data", async () => {
    await guest.post(`/journeys/${id}/wishlist`);
    await guest.post(`/journeys/${id}/reviews`, { "review[rating]": "7", "review[comment]": "ok" });
    await Booking.updateMany({}, { status: "cancelled" });
    await host.post(`/journeys/${id}?_method=DELETE`);

    assert.equal(await Listing.countDocuments(), 0);
    assert.equal(await Review.countDocuments(), 0);
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal(await BookedNight.countDocuments(), 0);
    assert.equal((await User.findOne({ username: "guesty" })).wishlist.length, 0);
});

test("unknown and malformed addresses give 404", async () => {
    assert.equal((await anon.get("/nope")).status, 404);
    assert.equal((await anon.get("/journeys/abc")).status, 404);
    assert.equal((await anon.get(`/journeys/${new mongoose.Types.ObjectId()}`)).status, 404);
});
