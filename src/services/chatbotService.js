import api from './api.jsx';

/**
 * Gửi câu hỏi đến chatbot AI.
 *
 * @param {string} message    - Câu hỏi người dùng
 * @param {Array}  history    - Lịch sử hội thoại [{role, parts:[{text}]}]
 * @param {string} sessionId  - ID phiên (optional, dùng để đối chiếu response)
 * @returns {Promise<{ answer: string, sources: Array, intent: string }>}
 */
export async function sendChatMessage(message, history = [], sessionId = null) {
    const response = await api.post('/chatbot', {
        message,
        history,
        sessionId,
    });
    return response.data;
}

export async function createBookingDraft(data) {
    const response = await api.post('/ai/booking-drafts', data);
    return response.data.draft;
}

export async function confirmBookingDraft(id, data) {
    const response = await api.post(`/ai/booking-drafts/${id}/confirm`, data);
    return response.data;
}

export async function confirmBookingProposal(id) {
    const response = await api.post(`/ai/booking-proposals/${id}/confirm`);
    return response.data;
}

export async function cancelBookingDraft(id) {
    const response = await api.post(`/ai/booking-drafts/${id}/cancel`);
    return response.data;
}
