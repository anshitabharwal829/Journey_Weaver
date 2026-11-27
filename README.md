# Journey_Weaver

Browse, list, review and book places to stay. Built with Node.js, Express, MongoDB, EJS, CSS and JavaScript.

## Features

- Sign up, log in and log out
- Create, edit and delete your own listings
- Search by title, city or country; filter by category and price; sort and paginate
- Reviews with ratings out of 10
- Bookings with double-booking protection, price preview, cancellation and a "My trips" page (no payments)
- Wishlist, and a profile page showing your listings, reviews and upcoming reservations
- Photo uploads through Cloudinary (optional) or image URLs

## Getting started

You need Node.js 20.12 or newer and a running MongoDB.

```bash
npm install
cp .env.example .env   # optional
npm run seed           # optional sample data; prints the demo login
npm start              # http://localhost:1234
```

`npm run dev` restarts the server when files change.

## Configuration

Set these in `.env`. See `.env.example`.

| Variable | Purpose |
| --- | --- |
| `PORT`, `MONGO_URL` | Server port and database address |
| `SESSION_SECRET` | Required when `NODE_ENV=production` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Enable photo uploads |

## Tests

```bash
npm test
```

Tests need MongoDB. They create a temporary database and drop it afterwards. Use `TEST_MONGO_URL` to point at another server.

## Before deploying

Sessions are kept in memory, so restarting the server logs everyone out. For production, add a persistent session store such as `connect-mongo`, serve over HTTPS and add rate limiting to login.

## Project layout

```
app.js            server setup
routes/           listings, bookings, users
models/           database models
views/            EJS pages
public/           CSS, JavaScript, images
middleware.js     login, ownership and validation checks
schema.js         form validation rules
init/seed.js      sample data
```
