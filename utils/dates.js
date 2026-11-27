// Stay dates are calendar days, stored as UTC midnight so they never shift with time zones.
const DAY = 24 * 60 * 60 * 1000;

const toDate = (text) => new Date(`${text}T00:00:00.000Z`);
const toText = (date) => date.toISOString().slice(0, 10);

// Today's calendar day where the server runs.
const today = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

const nightsBetween = (checkIn, checkOut) => Math.round((checkOut - checkIn) / DAY);

const nightsOf = (checkIn, checkOut) =>
    Array.from({ length: nightsBetween(checkIn, checkOut) }, (_, i) => new Date(checkIn.getTime() + i * DAY));

const format = (date) =>
    date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

module.exports = { DAY, toDate, toText, today, nightsBetween, nightsOf, format };
