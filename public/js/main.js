// Ask before destructive actions.
document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (event) => {
        if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
});

// Live price preview while choosing dates.
const bookingForm = document.getElementById("booking-form");
if (bookingForm) {
    const checkIn = bookingForm.elements["booking[checkIn]"];
    const checkOut = bookingForm.elements["booking[checkOut]"];
    const total = document.getElementById("booking-total");
    const initial = total.textContent;

    bookingForm.addEventListener("change", () => {
        if (checkIn.value) {
            const next = new Date(checkIn.value);
            next.setUTCDate(next.getUTCDate() + 1);
            checkOut.min = next.toISOString().slice(0, 10);
        }
        const nights = (new Date(checkOut.value) - new Date(checkIn.value)) / 86400000;
        total.textContent = nights > 0
            ? `${nights} night(s): ₹${(nights * Number(bookingForm.dataset.price)).toLocaleString("en-IN")}`
            : initial;
    });
}
