import { useState, useRef, useEffect, useCallback } from 'react';
import { FiMessageSquare, FiX, FiSend, FiMinimize2, FiBook } from 'react-icons/fi';
import {
    sendChatMessage,
    confirmBookingProposal,
    confirmBookingDraft,
    cancelBookingDraft,
} from '../services/chatbotService';
import { CHATBOT_HISTORY_CLEAR_EVENT } from '../services/authEvents';
import { bookingService } from '../services/bookingService';
import { copyText } from '../utils/clipboard';
import { canPayWithSepay, submitSepayCheckoutForm } from '../utils/sepayCheckout';
import { useAuth } from '../hooks/useAuth';

const PHONE_FORMAT_REGEX = /^(?=.*\d)[0-9+\s().-]{8,20}$/;
const CUSTOMER_INFO_ERROR_CODES = new Set(['CUSTOMER_INFO_REQUIRED', 'CUSTOMER_INFO_INVALID']);

// ============================================================
// CONSTANTS
// ============================================================

const WELCOME_MSG = {
    id: 'welcome',
    role: 'bot',
    text: '👋 Xin chào! Tôi là trợ lý AI của LakeSide Hotel.\nTôi có thể giúp bạn tra cứu phòng trống theo ngày thực tế, tìm hiểu giá phòng, dịch vụ, chính sách và tiện ích của khách sạn.\n\nBạn cần hỗ trợ gì?',
    sources: [],
};

const QUICK_QUESTIONS = [
    '📅 Còn phòng trống từ ngày mai không?',
    '🛏️ Giá và sức chứa các loại phòng?',
    '🕐 Giờ nhận phòng là mấy giờ?',
    '🏊 Khách sạn có những dịch vụ gì?',
    '❌ Chính sách hủy phòng thế nào?',
    '✈️ Có dịch vụ đưa đón sân bay không?',
];

// Phân loại màu badge cho sources
const CATEGORY_COLORS = {
    faq:     'bg-blue-500/20 text-blue-300 border-blue-500/30',
    policy:  'bg-purple-500/20 text-purple-300 border-purple-500/30',
    room:    'bg-amber-500/20 text-amber-300 border-amber-500/30',
    service: 'bg-green-500/20 text-green-300 border-green-500/30',
    contact: 'bg-red-500/20 text-red-300 border-red-500/30',
};

const CATEGORY_LABELS = {
    faq:     'FAQ',
    policy:  'Chính sách',
    room:    'Phòng nghỉ',
    service: 'Dịch vụ',
    contact: 'Liên hệ',
};

const formatDate = (date) => {
    const [year, month, day] = String(date || '').slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : date;
};

// ============================================================
// SUB-COMPONENTS
// ============================================================

/** Bubble tin nhắn */
function MessageBubble({
    msg,
    onConfirmProposal,
    onOpenDraftPayment,
    onCancelDraft,
    draftActionLoading,
}) {
    const isUser = msg.role === 'user';

    return (
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} gap-2`}>
            {/* Avatar bot */}
            {!isUser && (
                <div className="w-6 h-6 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-xs shrink-0 mt-0.5">
                    🏨
                </div>
            )}

            <div className="flex flex-col gap-1 max-w-[78%]">
                {/* Nội dung tin nhắn */}
                <div
                    className={`
                        rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap
                        ${isUser
                            ? 'bg-amber-500 text-black rounded-br-sm font-medium'
                            : 'bg-white/8 text-white/90 rounded-bl-sm border border-white/5'
                        }
                    `}
                >
                    {msg.text}
                </div>

                {!isUser && msg.bookingProposal && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-white/80">
                        <p className="font-bold text-amber-300">Đề xuất đặt phòng</p>
                        <p>Loại phòng: {msg.bookingProposal.room_name}</p>
                        <p>Nhận phòng: {formatDate(msg.bookingProposal.check_in_date)}</p>
                        <p>Trả phòng: {formatDate(msg.bookingProposal.check_out_date)}</p>
                        <p>Số khách: {msg.bookingProposal.guest_count}</p>
                        <p>Số phòng: {msg.bookingProposal.room_count}</p>
                        <p>Số đêm: {msg.bookingProposal.nights}</p>
                        <p>Giá mỗi đêm: {Number(msg.bookingProposal.price_per_night).toLocaleString('vi-VN')} VNĐ</p>
                        <p>Tổng: {Number(msg.bookingProposal.total_price).toLocaleString('vi-VN')} VNĐ</p>
                        <p className="mt-1 text-amber-200">Chưa giữ phòng</p>
                        {msg.proposalState ? (
                            <p className="mt-2 text-white/50">
                                {msg.proposalState === 'replaced' && 'Đề xuất này đã được thay thế.'}
                                {msg.proposalState === 'handled' && 'Đề xuất này đã được xử lý.'}
                                {msg.proposalState === 'cancelled' && 'Đề xuất này đã được hủy.'}
                            </p>
                        ) : (
                            <>
                                {msg.proposalNotice && (
                                    <p className="mt-2 text-amber-200">{msg.proposalNotice}</p>
                                )}
                                {msg.proposalError ? (
                                    <p className="mt-2 text-white/60">{msg.proposalError}</p>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={draftActionLoading === msg.bookingProposal.id}
                                        onClick={() => onConfirmProposal(msg.bookingProposal.id)}
                                        className="mt-2 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-black disabled:opacity-50"
                                    >
                                        {draftActionLoading === msg.bookingProposal.id
                                            ? 'Đang xác nhận...'
                                            : 'Xác nhận'}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}

                {!isUser && msg.draft && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-white/80">
                        <p className="font-bold text-amber-300">Bản đặt phòng đề xuất</p>
                        {msg.draft.rooms?.map((room) => (
                            <p key={room.id}>
                                {room.room_name} · Phòng {room.room_number} · {room.guest_count} khách · {Number(room.price_per_night).toLocaleString('vi-VN')} VNĐ/đêm
                            </p>
                        ))}
                        <p>Số phòng: {msg.draft.rooms?.length || 0}</p>
                        <p>Nhận phòng: {msg.draft.check_in_date}</p>
                        <p>Trả phòng: {msg.draft.check_out_date}</p>
                        <p>Tổng: {Number(msg.draft.total_price).toLocaleString('vi-VN')} VNĐ</p>
                        <p className="mt-1 whitespace-pre-wrap text-white/60">
                            {msg.draft.cancellation_policy}
                        </p>
                        <div className="mt-2 flex gap-2">
                            <button
                                type="button"
                                disabled={draftActionLoading === msg.draft.id}
                                onClick={() => onOpenDraftPayment(msg.draft)}
                                className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-black disabled:opacity-50"
                            >
                                Xác nhận đặt phòng
                            </button>
                            <button
                                type="button"
                                disabled={draftActionLoading === msg.draft.id}
                                onClick={() => onCancelDraft(msg.draft.id)}
                                className="rounded-lg border border-white/15 px-3 py-1.5 text-white/70 disabled:opacity-50"
                            >
                                Hủy
                            </button>
                        </div>
                    </div>
                )}

                {!isUser && msg.draftNotice && (
                    <p className="rounded-xl border border-white/10 bg-white/5 p-2 text-[11px] text-amber-200">
                        {msg.draftNotice}
                    </p>
                )}

                {/* Sources badges (chỉ hiển thị cho bot) */}
                {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1 pl-1">
                        <FiBook size={9} className="text-white/30 mt-0.5 shrink-0" />
                        {msg.sources.map((src, i) => (
                            <span
                                key={i}
                                className={`text-[9px] px-1.5 py-0.5 rounded-full border ${CATEGORY_COLORS[src.category] || 'bg-white/10 text-white/50 border-white/10'}`}
                            >
                                {CATEGORY_LABELS[src.category] || src.category}: {src.title}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

/** Typing indicator (3 chấm nhảy) */
function TypingIndicator() {
    return (
        <div className="flex justify-start gap-2">
            <div className="w-6 h-6 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-xs shrink-0 mt-0.5">
                🏨
            </div>
            <div className="bg-white/8 border border-white/5 rounded-2xl rounded-bl-sm px-4 py-3">
                <div className="flex gap-1 items-center">
                    {[0, 150, 300].map((delay) => (
                        <span
                            key={delay}
                            className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce"
                            style={{ animationDelay: `${delay}ms` }}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function ChatbotWidget() {
    const [isOpen, setIsOpen] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [messages, setMessages] = useState([WELCOME_MSG]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showQuick, setShowQuick] = useState(true);
    const [draftActionLoading, setDraftActionLoading] = useState(null);
    const [draftCheckout, setDraftCheckout] = useState(null);
    const [postBookingPayment, setPostBookingPayment] = useState(null);

    const messagesEndRef = useRef(null);
    const { user } = useAuth();
    const inputRef = useRef(null);
    const historyGenerationRef = useRef(0);
    const sepayTimeoutRef = useRef(null);

    const clearSepayTimeout = useCallback(() => {
        if (sepayTimeoutRef.current) {
            clearTimeout(sepayTimeoutRef.current);
            sepayTimeoutRef.current = null;
        }
    }, []);

    useEffect(() => () => clearSepayTimeout(), [clearSepayTimeout]);

    // sessionId cố định cho tab này (dùng để theo dõi phiên)
    const sessionId = useRef(`session_${Date.now()}`);

    useEffect(() => {
        const clearHistory = () => {
            historyGenerationRef.current += 1;
            sessionId.current = `session_${Date.now()}`;
            setMessages([WELCOME_MSG]);
            setInput('');
            setIsLoading(false);
            setShowQuick(true);
            setDraftActionLoading(null);
            setDraftCheckout(null);
            setPostBookingPayment(null);
        };

        window.addEventListener(CHATBOT_HISTORY_CLEAR_EVENT, clearHistory);
        return () => window.removeEventListener(CHATBOT_HISTORY_CLEAR_EVENT, clearHistory);
    }, []);

    // Scroll xuống cuối khi có tin nhắn mới
    useEffect(() => {
        if (isOpen && !isMinimized) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, isOpen, isMinimized]);

    // Focus input khi mở chat
    useEffect(() => {
        if (isOpen && !isMinimized) {
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [isOpen, isMinimized]);

    /**
     * Chuyển messages thành history format cho Gemini API.
     * Bỏ welcome message, chỉ lấy 10 lượt gần nhất.
     */
    const buildHistory = useCallback((msgs) => {
        return msgs
            .filter((m) => m.id !== 'welcome')
            .slice(-10)
            .map((m) => ({
                role: m.role === 'user' ? 'user' : 'model',
                parts: [{ text: m.text }],
            }));
    }, []);

    /**
     * Gửi câu hỏi (từ input hoặc quick question).
     */
    const handleSend = useCallback(async (overrideText) => {
        const messageText = (overrideText || input).trim();
        if (!messageText || isLoading) return;
        const generation = historyGenerationRef.current;

        setInput('');
        setShowQuick(false);

        // Thêm tin nhắn user ngay lập tức (optimistic UI)
        const userMsg = {
            id: Date.now(),
            role: 'user',
            text: messageText,
            sources: [],
        };
        setMessages((prev) => [...prev, userMsg]);
        setIsLoading(true);

        try {
            // Lấy history (không bao gồm userMsg vừa thêm, vì nó đã ở param message)
            const history = buildHistory(messages);

            const data = await sendChatMessage(
                messageText,
                history,
                sessionId.current
            );

            if (historyGenerationRef.current !== generation) return;
            const proposalUpdateState = data.bookingDraft
                ? 'handled'
                : data.proposalCancelled
                    ? 'cancelled'
                    : data.bookingProposal
                        ? 'replaced'
                        : null;
            setMessages((prev) => [
                ...prev.map((msg) => (
                    msg.bookingProposal && !msg.proposalState && !msg.proposalError && proposalUpdateState
                        ? { ...msg, proposalState: proposalUpdateState }
                        : msg
                )),
                {
                    id: Date.now() + 1,
                    role: 'bot',
                    text: data.answer,
                    sources: data.sources || [],
                    draft: data.bookingDraft || null,
                    bookingProposal: data.bookingProposal || null,
                    draftNotice: data.bookingDraftNotice || null,
                },
            ]);
        } catch (error) {
            if (historyGenerationRef.current !== generation) return;
            const status = error.response?.status;
            let errorText;

            if (status === 503) {
                errorText = '⚠️ Dịch vụ AI đang tạm thời quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ lễ tân: 1800-xxxx';
            } else if (status === 504) {
                errorText = '⚠️ Phản hồi mất quá lâu. Vui lòng thử lại hoặc đặt câu hỏi ngắn hơn.';
            } else if (status === 400) {
                errorText = '⚠️ Câu hỏi không hợp lệ. Vui lòng nhập lại.';
            } else if (status === 429) {
                errorText = '⚠️ Bạn đã gửi quá nhiều câu hỏi. Vui lòng chờ vài phút rồi thử lại.';
            } else {
                errorText = '⚠️ Đã có lỗi xảy ra. Vui lòng thử lại hoặc liên hệ lễ tân để được hỗ trợ trực tiếp.';
            }

            setMessages((prev) => [
                ...prev,
                { id: Date.now() + 1, role: 'bot', text: errorText, sources: [] },
            ]);
        } finally {
            if (historyGenerationRef.current === generation) {
                setIsLoading(false);
            }
        }
    }, [input, isLoading, messages, buildHistory]);

    const handleConfirmProposal = useCallback(async (proposalId) => {
        const generation = historyGenerationRef.current;
        setDraftActionLoading(proposalId);
        try {
            const result = await confirmBookingProposal(proposalId);
            if (historyGenerationRef.current !== generation) return;
            if (!result.draft) {
                throw new Error('Phản hồi xác nhận đề xuất không có booking draft.');
            }
            setMessages((prev) => prev.map((msg) => (
                msg.bookingProposal?.id === proposalId && msg.proposalState !== 'replaced'
                    ? {
                        ...msg,
                        text: 'Đã giữ tạm phòng thành công. Vui lòng kiểm tra thông tin bên dưới.',
                        bookingProposal: null,
                        draft: result.draft,
                        proposalNotice: null,
                        proposalError: null,
                    }
                    : msg
            )));
        } catch (error) {
            if (historyGenerationRef.current !== generation) return;
            const status = error.response?.status;
            const errorData = error.response?.data;
            if (status === 409 && errorData?.priceChanged && errorData.bookingProposal) {
                setMessages((prev) => prev.map((msg) => (
                    msg.bookingProposal?.id === proposalId && msg.proposalState !== 'replaced'
                        ? {
                            ...msg,
                            text: 'Giá phòng đã thay đổi. Vui lòng xem lại đề xuất mới.',
                            bookingProposal: errorData.bookingProposal,
                            proposalNotice: null,
                            proposalError: null,
                        }
                        : msg
                )));
            } else if (status === 404 || status === 409) {
                const reason = status === 404
                    ? 'Đề xuất đã hết hạn hoặc không còn tồn tại.'
                    : 'Phòng không còn trống hoặc đề xuất đã được sử dụng.';
                setMessages((prev) => prev.map((msg) => (
                    msg.bookingProposal?.id === proposalId && msg.proposalState !== 'replaced'
                        ? {
                            ...msg,
                            proposalError: `${reason} Hãy nhắn lại với bot để tạo đề xuất mới.`,
                        }
                        : msg
                )));
            } else {
                setMessages((prev) => prev.map((msg) => (
                    msg.bookingProposal?.id === proposalId && msg.proposalState !== 'replaced'
                        ? {
                            ...msg,
                            proposalNotice: errorData?.message
                                || 'Không thể xác nhận đề xuất lúc này. Vui lòng thử lại.',
                        }
                        : msg
                )));
            }
        } finally {
            if (historyGenerationRef.current === generation) {
                setDraftActionLoading(null);
            }
        }
    }, []);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleOpenDraftPayment = useCallback((draft) => {
        const total = Number(draft.total_price) || 0;
        setDraftCheckout({
            draft,
            paymentAmount: Math.round(total / 2),
            customerForm: null,
            customerError: null,
        });
    }, []);

    const handleConfirmDraft = useCallback(async (draftId, paymentAmount, customerForm = null) => {
        let customerPayload = {};
        if (customerForm) {
            const fullName = String(customerForm.full_name || '').trim();
            const phone = String(customerForm.phone || '').trim();
            const email = String(customerForm.email || '').trim();
            const idCard = String(customerForm.id_card || '').trim();
            let validationError = null;
            if (!fullName) validationError = 'Vui lòng nhập họ tên khách hàng.';
            else if (fullName.length > 150) validationError = 'Họ tên không được vượt quá 150 ký tự.';
            else if (!phone) validationError = 'Vui lòng nhập số điện thoại khách hàng.';
            else if (phone.length > 20) validationError = 'Số điện thoại không được vượt quá 20 ký tự.';
            else if (!PHONE_FORMAT_REGEX.test(phone)) {
                validationError = 'Số điện thoại không hợp lệ (8-20 ký tự, chỉ gồm số, +, khoảng trắng, -, ., (, )).';
            } else if (email.length > 150) validationError = 'Email không được vượt quá 150 ký tự.';
            else if (idCard.length > 50) validationError = 'Số CCCD/Passport không được vượt quá 50 ký tự.';

            if (validationError) {
                setDraftCheckout((current) => (current ? { ...current, customerError: validationError } : current));
                return;
            }
            customerPayload = { full_name: fullName, phone, email, id_card: idCard };
        }

        const generation = historyGenerationRef.current;
        setDraftActionLoading(draftId);
        setDraftCheckout((current) => (current ? { ...current, customerError: null } : current));
        try {
            const result = await confirmBookingDraft(draftId, {
                payment_amount: paymentAmount,
                payment_method: 'transfer',
                ...customerPayload,
            });
            if (historyGenerationRef.current !== generation) return;
            setDraftCheckout(null);
            setMessages((prev) => prev.map((msg) =>
                msg.draft?.id === draftId ? { ...msg, draft: null } : msg
            ));
            setMessages((prev) => [
                ...prev,
                {
                    id: Date.now(),
                    role: 'bot',
                    text: `${result.message}. Mã đặt phòng: #${result.bookingId}. Đơn đang chờ thanh toán.`,
                    sources: [],
                },
            ]);
            const createdBookingId = Number(result.bookingId);
            if (Number.isInteger(createdBookingId) && createdBookingId > 0) {
                setPostBookingPayment({
                    bookingId: createdBookingId,
                    loading: true,
                    error: null,
                    data: null,
                    qrFailed: false,
                    copyState: null,
                });
                try {
                    const { data } = await bookingService.getPaymentInstructions(createdBookingId);
                    if (historyGenerationRef.current !== generation) return;
                    setPostBookingPayment({
                        bookingId: createdBookingId,
                        loading: false,
                        error: null,
                        data,
                        qrFailed: false,
                        copyState: null,
                    });
                } catch (instructionsError) {
                    if (historyGenerationRef.current !== generation) return;
                    setPostBookingPayment({
                        bookingId: createdBookingId,
                        loading: false,
                        error: instructionsError.response?.data?.message
                            || 'Không thể tải hướng dẫn chuyển khoản. Bạn có thể xem lại trong mục Phòng của tôi.',
                        data: null,
                        qrFailed: false,
                        copyState: null,
                    });
                }
            }
        } catch (error) {
            if (historyGenerationRef.current !== generation) return;
            const status = error.response?.status;
            const errorData = error.response?.data;
            if (status === 400 && CUSTOMER_INFO_ERROR_CODES.has(errorData?.code)) {
                setDraftCheckout((current) => (current?.draft?.id === draftId ? {
                    ...current,
                    customerForm: current.customerForm || {
                        full_name: user?.user_name || '',
                        phone: '',
                        email: user?.email || '',
                        id_card: '',
                    },
                    customerError: errorData?.message || 'Vui lòng bổ sung thông tin khách hàng hợp lệ.',
                } : current));
                return;
            }
            if ((status === 409 && errorData?.status === 'EXPIRED') || status === 404) {
                setDraftCheckout(null);
                setMessages((prev) => [
                    ...prev.map((msg) => (msg.draft?.id === draftId ? { ...msg, draft: null } : msg)),
                    {
                        id: Date.now(),
                        role: 'bot',
                        text: 'Bản giữ phòng đã hết hạn hoặc không còn tồn tại. Vui lòng nhắn lại với bot để tạo bản giữ phòng mới.',
                        sources: [],
                    },
                ]);
                return;
            }
            if (errorData?.priceChanged) {
                setMessages((prev) => prev.map((msg) => (
                    msg.draft?.id === draftId
                        ? { ...msg, draft: { ...msg.draft, total_price: errorData.total_price } }
                        : msg
                )));
                setDraftCheckout((current) => current?.draft?.id === draftId ? {
                    ...current,
                    draft: { ...current.draft, total_price: errorData.total_price },
                    paymentAmount: Math.round(Number(errorData.total_price) / 2),
                } : current);
            }
            setMessages((prev) => [
                ...prev,
                {
                    id: Date.now(),
                    role: 'bot',
                    text: errorData?.message || 'Không thể xác nhận booking draft.',
                    sources: [],
                },
            ]);
        } finally {
            if (historyGenerationRef.current === generation) {
                setDraftActionLoading(null);
            }
        }
    }, [user]);

    const handleCancelDraft = useCallback(async (draftId) => {
        const generation = historyGenerationRef.current;
        setDraftActionLoading(draftId);
        try {
            await cancelBookingDraft(draftId);
            if (historyGenerationRef.current !== generation) return;
            setDraftCheckout((prev) => (prev?.draft?.id === draftId ? null : prev));
            setMessages((prev) => [
                ...prev.map((msg) => (msg.draft?.id === draftId ? { ...msg, draft: null } : msg)),
                {
                    id: Date.now(),
                    role: 'bot',
                    text: 'Đã hủy bản đặt phòng. Bạn có thể yêu cầu tìm phòng khác.',
                    sources: [],
                },
            ]);
        } catch (error) {
            if (historyGenerationRef.current !== generation) return;
            setMessages((prev) => [
                ...prev,
                {
                    id: Date.now(),
                    role: 'bot',
                    text: error.response?.data?.message || 'Không thể hủy booking draft.',
                    sources: [],
                },
            ]);
        } finally {
            if (historyGenerationRef.current === generation) {
                setDraftActionLoading(null);
            }
        }
    }, []);

    return (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">

            {/* ===== CHAT WINDOW ===== */}
            {isOpen && (
                <div
                    className={`
                        flex flex-col bg-[#111] border border-white/10 rounded-2xl shadow-2xl
                        transition-all duration-300 overflow-hidden
                        ${isMinimized ? 'h-14 w-80' : 'w-80 sm:w-96 h-[540px]'}
                    `}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-amber-600 to-amber-500 shrink-0">
                        <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-black/20 flex items-center justify-center text-sm">
                                🏨
                            </div>
                            <div>
                                <p className="text-xs font-bold text-black leading-none">LakeSide AI</p>
                                <p className="text-[10px] text-black/70 leading-none mt-0.5">
                                    {isLoading ? '● Đang trả lời...' : '● Trực tuyến'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setIsMinimized((v) => !v)}
                                className="p-1.5 rounded-full hover:bg-black/20 transition text-black"
                                title={isMinimized ? 'Phóng to' : 'Thu nhỏ'}
                                aria-label={isMinimized ? 'Phóng to chat' : 'Thu nhỏ chat'}
                            >
                                <FiMinimize2 size={14} />
                            </button>
                            <button
                                onClick={() => { setIsOpen(false); setIsMinimized(false); }}
                                className="p-1.5 rounded-full hover:bg-black/20 transition text-black"
                                title="Đóng"
                                aria-label="Đóng chatbot"
                            >
                                <FiX size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Body (ẩn khi minimize) */}
                    {!isMinimized && (
                        <>
                            {/* Danh sách tin nhắn */}
                            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
                                {messages.map((msg) => (
                                    <MessageBubble
                                        key={msg.id}
                                        msg={msg}
                                        onConfirmProposal={handleConfirmProposal}
                                        onOpenDraftPayment={handleOpenDraftPayment}
                                        onCancelDraft={handleCancelDraft}
                                        draftActionLoading={draftActionLoading}
                                    />
                                ))}

                                {isLoading && <TypingIndicator />}

                                <div ref={messagesEndRef} />
                            </div>

                            {/* Quick Questions – chỉ hiện khi chưa gửi câu hỏi */}
                            {showQuick && (
                                <div className="px-3 pb-2 flex flex-wrap gap-1.5 shrink-0">
                                    {QUICK_QUESTIONS.map((q) => (
                                        <button
                                            key={q}
                                            onClick={() => handleSend(q)}
                                            disabled={isLoading}
                                            className="text-[10px] px-2.5 py-1 rounded-full border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 disabled:opacity-50 transition"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Input area */}
                            <div className="px-3 pb-3 shrink-0">
                                <div className="flex items-end gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2 focus-within:border-amber-500/50 transition">
                                    <textarea
                                        ref={inputRef}
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyDown={handleKeyDown}
                                        placeholder="Nhập câu hỏi... (Enter để gửi)"
                                        rows={1}
                                        maxLength={1000}
                                        className="flex-1 bg-transparent text-white text-xs placeholder-white/30 resize-none focus:outline-none max-h-24"
                                        style={{ lineHeight: '1.6' }}
                                        aria-label="Nhập câu hỏi"
                                    />
                                    <button
                                        onClick={() => handleSend()}
                                        disabled={!input.trim() || isLoading}
                                        className="p-1.5 bg-amber-500 rounded-lg text-black hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition shrink-0 mb-0.5"
                                        aria-label="Gửi câu hỏi"
                                    >
                                        <FiSend size={13} />
                                    </button>
                                </div>
                                <p className="text-center text-[9px] text-white/20 mt-1.5">
                                    Powered by Gemini AI · LakeSide Hotel
                                </p>
                            </div>
                        </>
                    )}
                </div>
            )}

            {draftCheckout && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
                    <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-[#181818] border border-white/10 shadow-2xl">
                        <div className="rounded-t-2xl bg-amber-500 px-5 py-4 text-black">
                            <p className="font-bold">Thanh toán đặt phòng</p>
                            <p className="text-xs opacity-70">Chọn thanh toán cọc hoặc thanh toán toàn bộ</p>
                        </div>
                        <div className="space-y-4 p-5">
                            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/80">
                                {draftCheckout.draft.rooms?.map((room) => (
                                    <p key={room.id}>
                                        {room.room_name} · Phòng {room.room_number} · {room.guest_count} khách
                                    </p>
                                ))}
                                <p>Số phòng: {draftCheckout.draft.rooms?.length || 0}</p>
                                <p>Nhận phòng: {draftCheckout.draft.check_in_date}</p>
                                <p>Trả phòng: {draftCheckout.draft.check_out_date}</p>
                                <p className="mt-2 whitespace-pre-wrap text-white/50">
                                    {draftCheckout.draft.cancellation_policy}
                                </p>
                                <p className="mt-2 text-lg font-bold text-amber-300">
                                    Tổng: {Number(draftCheckout.draft.total_price).toLocaleString('vi-VN')} VNĐ
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDraftCheckout((current) => ({
                                        ...current,
                                        paymentAmount: Math.round(Number(current.draft.total_price) / 2),
                                    }))}
                                    className={`rounded-xl border px-3 py-3 text-sm font-bold ${
                                        draftCheckout.paymentAmount < Number(draftCheckout.draft.total_price)
                                            ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                                            : 'border-white/10 text-white/50'
                                    }`}
                                >
                                    Cọc 50%
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDraftCheckout((current) => ({
                                        ...current,
                                        paymentAmount: Number(current.draft.total_price),
                                    }))}
                                    className={`rounded-xl border px-3 py-3 text-sm font-bold ${
                                        draftCheckout.paymentAmount === Number(draftCheckout.draft.total_price)
                                            ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                                            : 'border-white/10 text-white/50'
                                    }`}
                                >
                                    Thanh toán 100%
                                </button>
                            </div>

                            <div className="text-center">
                                <p className="text-xs text-white/50">Số tiền cần thanh toán</p>
                                <p className="mt-1 text-2xl font-black text-white">
                                    {Number(draftCheckout.paymentAmount).toLocaleString('vi-VN')} VNĐ
                                </p>
                                <p className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                                    Mã QR chuyển khoản sẽ hiển thị ngay sau khi đặt phòng.
                                </p>
                            </div>

                            {draftCheckout.customerForm && (
                                <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-white/5 p-3 text-xs">
                                    <p className="font-semibold text-amber-300">
                                        Bổ sung thông tin khách hàng lần đầu đặt phòng
                                    </p>
                                    {draftCheckout.customerError && (
                                        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
                                            {draftCheckout.customerError}
                                        </p>
                                    )}
                                    <div className="space-y-1">
                                        <label className="block text-[11px] text-white/70">Họ và tên *</label>
                                        <input
                                            type="text"
                                            required
                                            maxLength={150}
                                            value={draftCheckout.customerForm.full_name}
                                            onChange={(e) => setDraftCheckout((current) => ({
                                                ...current,
                                                customerError: null,
                                                customerForm: { ...current.customerForm, full_name: e.target.value },
                                            }))}
                                            placeholder="Nguyễn Văn A"
                                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="block text-[11px] text-white/70">Số điện thoại *</label>
                                        <input
                                            type="tel"
                                            required
                                            maxLength={20}
                                            value={draftCheckout.customerForm.phone}
                                            onChange={(e) => setDraftCheckout((current) => ({
                                                ...current,
                                                customerError: null,
                                                customerForm: { ...current.customerForm, phone: e.target.value },
                                            }))}
                                            placeholder="0901234567"
                                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="block text-[11px] text-white/70">Email</label>
                                        <input
                                            type="email"
                                            maxLength={150}
                                            value={draftCheckout.customerForm.email}
                                            onChange={(e) => setDraftCheckout((current) => ({
                                                ...current,
                                                customerError: null,
                                                customerForm: { ...current.customerForm, email: e.target.value },
                                            }))}
                                            placeholder="example@gmail.com"
                                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="block text-[11px] text-white/70">CCCD / Passport (tùy chọn)</label>
                                        <input
                                            type="text"
                                            maxLength={50}
                                            value={draftCheckout.customerForm.id_card}
                                            onChange={(e) => setDraftCheckout((current) => ({
                                                ...current,
                                                customerError: null,
                                                customerForm: { ...current.customerForm, id_card: e.target.value },
                                            }))}
                                            placeholder="012345678901"
                                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                                        />
                                    </div>
                                </div>
                            )}

                            <button
                                type="button"
                                disabled={draftActionLoading === draftCheckout.draft.id}
                                onClick={() => handleConfirmDraft(
                                    draftCheckout.draft.id,
                                    draftCheckout.paymentAmount,
                                    draftCheckout.customerForm
                                )}
                                className="w-full rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50"
                            >
                                {draftActionLoading === draftCheckout.draft.id
                                    ? 'Đang đặt phòng...'
                                    : 'Đặt phòng'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setDraftCheckout(null)}
                                className="w-full py-1 text-xs text-white/50 hover:text-white"
                            >
                                Quay lại
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {postBookingPayment && (
                <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4">
                    <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-[#181818] border border-white/10 shadow-2xl">
                        <div className="rounded-t-2xl bg-emerald-600 px-5 py-4 text-white">
                            <p className="font-bold">Hướng dẫn chuyển khoản · Đơn #{postBookingPayment.bookingId}</p>
                            <p className="text-xs opacity-90">
                                {Number(postBookingPayment.data?.paid_amount) > 0
                                    ? (Number(postBookingPayment.data?.remaining_amount) === 0
                                        ? 'Đã xác nhận thanh toán đủ'
                                        : 'Đã xác nhận một phần thanh toán')
                                    : 'Chờ thanh toán. Lễ tân sẽ xác nhận sau khi nhận được tiền'}
                            </p>
                        </div>
                        <div className="space-y-3 p-5 text-xs text-white/85">
                            {postBookingPayment.loading && (
                                <p className="py-6 text-center text-white/60">Đang tải thông tin chuyển khoản...</p>
                            )}
                            {postBookingPayment.error && (
                                <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-300">
                                    {postBookingPayment.error}
                                </p>
                            )}
                            {postBookingPayment.data && (
                                <>
                                    <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                                        Vui lòng chuyển khoản trong vòng <strong>{postBookingPayment.data.hold_hours} giờ</strong>.
                                        Lễ tân sẽ xác nhận sau khi nhận được tiền.
                                    </p>

                                    {postBookingPayment.data.qr_url && !postBookingPayment.qrFailed && (
                                        <div className="flex justify-center py-1">
                                            <img
                                                src={postBookingPayment.data.qr_url}
                                                alt="Mã QR chuyển khoản"
                                                onError={() => setPostBookingPayment((current) => (
                                                    current ? { ...current, qrFailed: true } : current
                                                ))}
                                                className="h-44 w-44 rounded-xl border border-white/10 bg-white p-1"
                                            />
                                        </div>
                                    )}

                                    {postBookingPayment.data.bank_configured ? (
                                        <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-white/50">Ngân hàng:</span>
                                                <span className="font-semibold text-white">{postBookingPayment.data.bank_name}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-white/50">Số tài khoản:</span>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono font-bold text-white">{postBookingPayment.data.account_no}</span>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            const ok = await copyText(postBookingPayment.data.account_no);
                                                            setPostBookingPayment((c) => (c ? {
                                                                ...c,
                                                                copyState: { field: 'account_no', status: ok ? 'copied' : 'failed' },
                                                            } : c));
                                                        }}
                                                        className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-white/10"
                                                    >
                                                        {postBookingPayment.copyState?.field === 'account_no'
                                                            ? (postBookingPayment.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                                                            : 'Sao chép'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-white/50">Chủ tài khoản:</span>
                                                <span className="font-semibold text-white text-right">{postBookingPayment.data.account_name}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-white/50">Số tiền:</span>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-bold text-amber-300">
                                                        {Number(postBookingPayment.data.pending_amount).toLocaleString('vi-VN')} VNĐ
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            const ok = await copyText(Math.round(postBookingPayment.data.pending_amount));
                                                            setPostBookingPayment((c) => (c ? {
                                                                ...c,
                                                                copyState: { field: 'amount', status: ok ? 'copied' : 'failed' },
                                                            } : c));
                                                        }}
                                                        className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-white/10"
                                                    >
                                                        {postBookingPayment.copyState?.field === 'amount'
                                                            ? (postBookingPayment.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                                                            : 'Sao chép'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-white/50">Nội dung CK:</span>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono font-bold text-emerald-300">
                                                        {postBookingPayment.data.transfer_content}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            const ok = await copyText(postBookingPayment.data.transfer_content);
                                                            setPostBookingPayment((c) => (c ? {
                                                                ...c,
                                                                copyState: { field: 'ref', status: ok ? 'copied' : 'failed' },
                                                            } : c));
                                                        }}
                                                        className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-white/10"
                                                    >
                                                        {postBookingPayment.copyState?.field === 'ref'
                                                            ? (postBookingPayment.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                                                            : 'Sao chép'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
                                            Chưa cấu hình tài khoản nhận chuyển khoản. Vui lòng thanh toán tại quầy hoặc liên hệ lễ tân.
                                        </p>
                                    )}

                                    {canPayWithSepay(postBookingPayment.data) && (
                                        <div className="space-y-2 border-t border-white/10 pt-2">
                                            {postBookingPayment.sepayError && (
                                                <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-[11px] text-red-300">
                                                    {postBookingPayment.sepayError}
                                                </p>
                                            )}
                                            <button
                                                type="button"
                                                disabled={postBookingPayment.sepaySubmitting}
                                                onClick={async () => {
                                                    clearSepayTimeout();
                                                    setPostBookingPayment((c) => (c ? {
                                                        ...c,
                                                        sepaySubmitting: true,
                                                        sepayError: null,
                                                    } : c));
                                                    try {
                                                        const res = await bookingService.createSepayCheckout(postBookingPayment.bookingId);
                                                        submitSepayCheckoutForm(res.data);
                                                        sepayTimeoutRef.current = setTimeout(() => {
                                                            setPostBookingPayment((c) => (c ? {
                                                                ...c,
                                                                sepaySubmitting: false,
                                                                sepayError:
                                                                    'Nếu trang chưa chuyển, hãy tắt tiện ích chặn cửa sổ hoặc thử lại.',
                                                            } : c));
                                                        }, 8000);
                                                    } catch (err) {
                                                        clearSepayTimeout();
                                                        setPostBookingPayment((c) => (c ? {
                                                            ...c,
                                                            sepaySubmitting: false,
                                                            sepayError:
                                                                err?.response?.data?.message ||
                                                                'Không thể khởi tạo thanh toán qua SePay. Vui lòng thử lại.',
                                                        } : c));
                                                    }
                                                }}
                                                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                                            >
                                                {postBookingPayment.sepaySubmitting
                                                    ? 'Đang chuyển sang SePay...'
                                                    : 'Thanh toán qua SePay'}
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    clearSepayTimeout();
                                    setPostBookingPayment(null);
                                }}
                                className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-black hover:bg-amber-400"
                            >
                                Đóng
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== FAB BUTTON ===== */}
            <div className="relative">
                {/* Pulse animation khi đóng */}
                {!isOpen && (
                    <span className="absolute inset-0 rounded-full bg-amber-500/40 animate-ping" />
                )}
                <button
                    onClick={() => {
                        setIsOpen((v) => !v);
                        setIsMinimized(false);
                    }}
                    className={`
                        relative w-14 h-14 rounded-full shadow-2xl flex items-center justify-center
                        transition-all duration-300 hover:scale-110 active:scale-95
                        ${isOpen
                            ? 'bg-white/10 border border-white/20 text-white'
                            : 'bg-gradient-to-br from-amber-500 to-amber-600 text-black'
                        }
                    `}
                    title={isOpen ? 'Đóng chat' : 'Chat với AI hỗ trợ'}
                    aria-label={isOpen ? 'Đóng chatbot' : 'Mở chatbot'}
                >
                    {isOpen ? <FiX size={22} /> : <FiMessageSquare size={22} />}
                </button>
            </div>
        </div>
    );
}
