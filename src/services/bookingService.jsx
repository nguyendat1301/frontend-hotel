import api from "./api";


const createBooking = (bookingData) => api.post("/bookings", bookingData);

const scanIdCard = ({ front, back }) => {
    const formData = new FormData();
    formData.append("front", front);
    formData.append("back", back);
    return api.post("/bookings/scan-id-card", formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });
};

const getBookings = (config) => api.get("/bookings", config);

const getMyBookings = (config) => api.get("/bookings/my-bookings", config);

const getPaymentInstructions = (id) => api.get(`/bookings/${id}/payment-instructions`);

const updateStatus = (id, data) => api.put(`/bookings/${id}/status`, data);

const payFull = (id, data) => api.post(`/bookings/${id}/pay-full`, data);

const confirmPayment = (bookingId, paymentId) =>
    api.post(`/bookings/${bookingId}/payments/${paymentId}/confirm`);

const rejectPayment = (bookingId, paymentId) =>
    api.post(`/bookings/${bookingId}/payments/${paymentId}/reject`);

const deleteBooking = (id) => api.delete(`/bookings/${id}`);

export const bookingService = {
    createBooking,
    scanIdCard,
    getBookings,
    getMyBookings,
    getPaymentInstructions,
    updateStatus,
    payFull,
    confirmPayment,
    rejectPayment,
    deleteBooking,
};
