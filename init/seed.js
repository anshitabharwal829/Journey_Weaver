// Adds sample data to an empty database. It never deletes or overwrites anything.
try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== "ENOENT") throw err;
}

const crypto = require("crypto");
const mongoose = require("mongoose");
const Listing = require("../models/listing.js");
const User = require("../models/user.js");

const samples = [
    ["Beachfront Cottage", "Wake up to the sound of waves, steps from the sand.", 3500, "Goa", "India", "Beach"],
    ["Pine Ridge Cabin", "A quiet wooden cabin surrounded by deodar forest.", 2800, "Manali", "India", "Cabin"],
    ["Lake View Retreat", "Balcony rooms looking straight over the water.", 4200, "Udaipur", "India", "Lakefront"],
    ["Old Town Haveli", "A restored courtyard house in the heart of the old city.", 5100, "Jaipur", "India", "Heritage"],
    ["Downtown Studio", "Compact and bright, close to transit and cafés.", 2200, "Bengaluru", "India", "City"],
    ["Tea Garden Bungalow", "Misty mornings among rolling tea estates.", 3900, "Munnar", "India", "Countryside"],
    ["Himalayan Homestay", "Home-cooked meals and big mountain views.", 1800, "Leh", "India", "Mountains"],
    ["Alpine Chalet", "Fireplace, snow and ski trails at the door.", 12500, "Zermatt", "Switzerland", "Mountains"],
    ["Cliffside Villa", "Infinity pool above a turquoise bay.", 15000, "Santorini", "Greece", "Beach"],
    ["Rice Field Hideaway", "An open-air bamboo house between paddy terraces.", 4600, "Ubud", "Indonesia", "Countryside"],
];

async function seed() {
    if (process.env.NODE_ENV === "production") throw new Error("Seeding is for development only");
    await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/Journey_Weaver");

    if (await Listing.exists({})) {
        console.log("Listings already exist, so nothing was added.");
        return;
    }

    let host = await User.findOne({ username: "demohost" });
    if (!host) {
        const password = crypto.randomBytes(9).toString("base64url");
        host = await User.register(new User({ username: "demohost", email: "demohost@example.com" }), password);
        console.log(`Demo host created. Username: demohost  Password: ${password}`);
    }

    await Listing.insertMany(
        samples.map(([title, description, price, location, country, category]) => ({
            title, description, price, location, country, category, owner: host._id,
        }))
    );
    console.log(`Added ${samples.length} sample listings.`);
}

seed()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
