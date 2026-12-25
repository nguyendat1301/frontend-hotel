import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, X, XCircle } from 'lucide-react';
import Navbar from '../components/Home/HomeNavabar';
import { useAuth } from '../hooks/useAuth.js';
import { bookingService } from '../services/bookingService';
import { copyText } from '../utils/clipboard';
import { formatDateOnly } from '../utils/dateOnly';
import { canPayWithSepay, submitSepayCheckoutForm } from '../utils/sepayCheckout';

const PAYMENT_STATUS_DISPLAY = {
  PAID: { label: '✓ Đã xong', className: 'text-green-600' },
  PARTIAL_PAID: { label: 'Một phần', className: 'text-amber-500' },
  UNPAID: { label: 'Chưa thanh toán', className: 'text-red-500' },
};

const PAYMENT_ITEM_STATUS_LABEL = {
  PAID: 'Đã xác nhận',
  PENDING: 'Chờ xác nhận',
  FAILED: 'Đã từ chối / Hủy',
};

const hasConfirmedPayment = (booking) =>
  Number(booking?.paid_amount) > 0
  || booking?.payments?.some((payment) => payment?.status === 'PAID');

const hasPendingPayment = (booking) =>
  booking?.status?.toLowerCase() !== 'cancelled'
  && booking?.payments?.some((payment) => payment?.status === 'PENDING');

const parsePositiveIntParam = (value) => {
  if (!value || !/^[1-9]\d*$/.test(String(value).trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

const MyBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [transferModal, setTransferModal] = useState(null);
  const [sepaySubmitting, setSepaySubmitting] = useState(false);
  const [sepayError, setSepayError] = useState(null);
  const sepayTimeoutRef = useRef(null);
  const [bookingToCancel, setBookingToCancel] = useState(null);

  const clearSepayTimeout = useCallback(() => {
    if (sepayTimeoutRef.current) {
      clearTimeout(sepayTimeoutRef.current);
      sepayTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => () => clearSepayTimeout(), [clearSepayTimeout]);
  const [notification, setNotification] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!notification) return undefined;

    const timeout = setTimeout(() => setNotification(null), 4000);
    return () => clearTimeout(timeout);
  }, [notification]);

  const fetchBookings = useCallback(async () => {
    try {
      setLoading(true);
      const response = await bookingService.getMyBookings();
      setBookings(response?.data?.data || []);
      setError(null);
    } catch (err) {
      console.error("Fetch error:", err);
      setError('Không thể tải danh sách đặt phòng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    fetchBookings();
  }, [user, navigate, fetchBookings]);

  const handleCancel = async () => {
    if (!bookingToCancel) return;

    setIsCancelling(true);
    try {
      await bookingService.updateStatus(bookingToCancel.id, { status: 'cancelled' });
      setNotification({ type: 'success', message: `Đã hủy đơn đặt phòng #${bookingToCancel.id}.` });
      setBookingToCancel(null);
      await fetchBookings();
    } catch (err) {
      const status = err.response?.status;
      const serverMessage = err.response?.data?.message;
      setNotification({
        type: 'error',
        message: status >= 400 && status < 500 && serverMessage
          ? serverMessage
          : 'Không thể hủy phòng. Vui lòng thử lại.',
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const openTransferInstructions = useCallback(async (bookingId) => {
    clearSepayTimeout();
    setSepayError(null);
    setSepaySubmitting(false);
    setTransferModal({
      bookingId,
      loading: true,
      error: null,
      data: null,
      qrFailed: false,
      copyState: null,
    });
    try {
      const { data } = await bookingService.getPaymentInstructions(bookingId);
      setTransferModal({
        bookingId,
        loading: false,
        error: null,
        data,
        qrFailed: false,
        copyState: null,
      });
    } catch (err) {
      setTransferModal({
        bookingId,
        loading: false,
        error: err.response?.data?.message || 'Không thể tải hướng dẫn chuyển khoản.',
        data: null,
        qrFailed: false,
        copyState: null,
      });
    }
  }, [clearSepayTimeout]);

  const closeTransferModal = useCallback(() => {
    clearSepayTimeout();
    setSepaySubmitting(false);
    setSepayError(null);
    setTransferModal(null);
    if (searchParams.has('pay')) {
      const next = new URLSearchParams(searchParams);
      next.delete('pay');
      setSearchParams(next, { replace: true });
    }
  }, [clearSepayTimeout, searchParams, setSearchParams]);

  useEffect(() => {
    if (!user) return;
    const payBookingId = parsePositiveIntParam(searchParams.get('pay'));
    if (payBookingId) {
      openTransferInstructions(payBookingId);
    }
  }, [user, searchParams, openTransferInstructions]);

  // Helper render badges (Màu sắc nhẹ nhàng hơn cho nền trắng)
  const renderStatusBadge = (status) => {
    const configs = {
      booked: "bg-blue-100 text-blue-600 border border-blue-200",
      checked_in: "bg-green-100 text-green-600 border border-green-200",
      checked_out: "bg-gray-100 text-gray-600 border border-gray-200",
      cancelled: "bg-red-100 text-red-600 border border-red-200",
    };
    const current = status?.toLowerCase();
    return (
      <span className={`px-2 py-1 text-[10px] uppercase tracking-wider rounded-md font-bold ${configs[current] || configs.checked_out}`}>
        {status}
      </span>
    );
  };

  if (!user) return null;

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center bg-gray-50">
        <div className="animate-spin w-12 h-12 border-4 border-t-amber-500 border-gray-200 rounded-full mb-4"></div>
        <p className="text-gray-500 animate-pulse font-medium">Đang tải danh sách...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 pt-24 pb-10">
      <Navbar />

      {notification && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 top-20 z-[120] flex max-w-sm items-start gap-3 rounded-xl border p-4 shadow-lg ${
            notification.type === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : 'border-red-200 bg-white text-red-800'
          }`}
        >
          {notification.type === 'success'
            ? <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={20} />
            : <XCircle className="mt-0.5 shrink-0 text-red-600" size={20} />}
          <p className="flex-1 text-sm font-medium">{notification.message}</p>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Đóng thông báo"
            className="text-slate-400 transition hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4">
        <header className="flex justify-between items-end mb-8 border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">Phòng của tôi</h1>
            <p className="text-gray-500 mt-1">Quản lý các lịch đặt phòng và trạng thái thanh toán</p>
          </div>
          <span className="text-sm font-semibold text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-100">
            {bookings.length} lượt đặt
          </span>
        </header>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-xl mb-6 text-center">
            {error}
          </div>
        )}

        {bookings.length === 0 ? (
          <EmptyState onNavigate={() => navigate('/home')} />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {bookings.map((booking) => {
              const roomsCount = booking.rooms?.length || 1;
              const hasMultipleRooms = roomsCount > 1;

              return (
                <div
                  key={booking.id}
                  className="group bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col shadow-sm"
                >
                  {/* IMAGE SECTION */}
                  <div className="relative h-48 overflow-hidden">
                    <img
                      src={booking.room_type?.image1 || booking.room?.room_type?.image1 || booking.image1 || "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&q=80"}
                      alt={`Đơn đặt phòng #${booking.id}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 shadow-sm flex items-center gap-1.5">
                      {renderStatusBadge(booking.status)}
                      {hasMultipleRooms && (
                        <span className="bg-indigo-600/90 text-white text-[10px] font-bold px-2 py-1 rounded-md uppercase tracking-wider backdrop-blur-xs">
                          {roomsCount} phòng
                        </span>
                      )}
                    </div>
                  </div>

                  {/* CONTENT SECTION */}
                  <div className="p-6 space-y-4 flex-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-xs font-mono font-semibold text-slate-400">Đơn hàng #{booking.id}</span>
                        <h3 className="text-xl font-bold text-gray-800">
                          {hasMultipleRooms ? `Đặt ${roomsCount} phòng` : `Phòng ${booking.room_number}`}
                        </h3>
                      </div>
                      <div className="text-right">
                        <p className="text-amber-600 font-bold text-xl font-mono">
                          {Number(booking.total_price).toLocaleString()}đ
                        </p>
                      </div>
                    </div>

                    {/* Danh sách các phòng trong đơn */}
                    {booking.rooms && booking.rooms.length > 0 ? (
                      <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-100 max-h-36 overflow-y-auto">
                        {booking.rooms.map((rm, idx) => (
                          <div key={idx} className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-slate-800">
                              Phòng {rm.room_number} <span className="text-[10px] font-normal text-slate-500">({rm.room_name})</span>
                            </span>
                            <span className="text-slate-600 font-medium">
                              {Number(rm.subtotal).toLocaleString()}₫
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        Phòng: <b>{booking.room_number}</b>
                      </div>
                    )}

                    <div className="flex items-center text-sm text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100">
                      <span className="flex-1 text-center font-medium">{formatDateOnly(booking.check_in_date)}</span>
                      <span className="px-3 text-amber-500 font-bold">→</span>
                      <span className="flex-1 text-center font-medium">{formatDateOnly(booking.check_out_date)}</span>
                    </div>

                    <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                      <span className="text-gray-500">Thanh toán:</span>
                      <span className={`font-bold ${PAYMENT_STATUS_DISPLAY[booking.payment_status]?.className || 'text-red-500'}`}>
                        {PAYMENT_STATUS_DISPLAY[booking.payment_status]?.label || 'Chưa thanh toán'}
                      </span>
                    </div>

                    {booking.payments?.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs">
                        {booking.payments.map((payment) => (
                          <div key={payment.id} className="flex items-center justify-between gap-2 text-slate-600">
                            <span className="font-medium">
                              {Number(payment.amount).toLocaleString()}₫ · {PAYMENT_ITEM_STATUS_LABEL[payment.status] || payment.status}
                            </span>
                            {payment.status === 'PAID' && payment.paid_at && (
                              <span className="text-[11px] text-slate-400">
                                Ngày thanh toán: {formatDateOnly(payment.paid_at)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {hasPendingPayment(booking) && (
                      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-800 space-y-2">
                        <p className="font-semibold">Đang chờ lễ tân đối soát chuyển khoản</p>
                        <button
                          type="button"
                          onClick={() => openTransferInstructions(booking.id)}
                          className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
                        >
                          Xem hướng dẫn chuyển khoản &amp; mã QR
                        </button>
                      </div>
                    )}

                    {booking.remaining_amount > 0 && booking.status?.toLowerCase() !== 'cancelled' && (
                      <div className="bg-amber-50 p-3 rounded-xl border border-amber-100 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs text-amber-700 uppercase font-bold tracking-tight">Dư nợ:</span>
                          <span className="text-amber-600 font-black">
                            {Number(booking.remaining_amount).toLocaleString()}đ
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-700">
                          Thanh toán trực tuyến, chuyển khoản hoặc thanh toán tại quầy.
                        </p>
                        {!hasPendingPayment(booking) && (
                          <button
                            type="button"
                            onClick={() => openTransferInstructions(booking.id)}
                            className="w-full rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
                          >
                            Thanh toán
                          </button>
                        )}
                      </div>
                    )}

                    {/* ACTION BUTTONS */}
                    <div className="flex gap-3 pt-2">
                      {booking.status?.toLowerCase() === 'booked' && (
                        hasConfirmedPayment(booking) ? (
                          <button
                            type="button"
                            disabled
                            title="Đơn đã có khoản thanh toán được xác nhận. Vui lòng liên hệ lễ tân để hủy."
                            className="flex-1 border border-gray-200 bg-gray-100 text-gray-400 py-3 rounded-xl text-xs font-semibold cursor-not-allowed px-2"
                          >
                            Liên hệ lễ tân để hủy
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBookingToCancel(booking)}
                            className="flex-1 border border-gray-200 hover:border-red-500 hover:bg-red-50 text-gray-500 hover:text-red-600 py-3 rounded-xl text-sm font-semibold transition cursor-pointer"
                          >
                            Hủy đơn đặt
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {bookingToCancel && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isCancelling) {
              setBookingToCancel(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-booking-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle size={24} />
            </div>
            <h2 id="cancel-booking-title" className="text-xl font-bold text-slate-900">
              Hủy đơn đặt phòng?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Bạn có chắc chắn muốn hủy đơn <strong>#{bookingToCancel.id}</strong> không?
              Thao tác này sẽ cập nhật trạng thái đơn đặt phòng.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setBookingToCancel(null)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Giữ đơn
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancel}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCancelling ? 'Đang hủy...' : 'Xác nhận hủy'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* MODAL HƯỚNG DẪN CHUYỂN KHOẢN SAU KHI ĐẶT PHÒNG */}
      {transferModal && (
        <div
          className="fixed inset-0 bg-gray-900/60 backdrop-blur-md flex justify-center items-center z-[100] p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeTransferModal();
          }}
        >
          <div className="bg-white border border-gray-100 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900">
                    Hướng dẫn chuyển khoản · Đơn #{transferModal.bookingId}
                  </h2>
                  <p className={`text-xs font-medium mt-0.5 ${
                    Number(transferModal.data?.paid_amount) > 0 ? 'text-emerald-700' : 'text-blue-700'
                  }`}>
                    {Number(transferModal.data?.paid_amount) > 0
                      ? (Number(transferModal.data?.remaining_amount) === 0
                        ? 'Đã xác nhận thanh toán đủ'
                        : 'Đã xác nhận một phần thanh toán')
                      : 'Chờ thanh toán. Lễ tân sẽ xác nhận sau khi nhận được tiền'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeTransferModal}
                  aria-label="Đóng hướng dẫn chuyển khoản"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>

              {transferModal.loading && (
                <p className="py-8 text-center text-sm text-gray-500">Đang tải thông tin chuyển khoản...</p>
              )}

              {transferModal.error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {transferModal.error}
                </div>
              )}

              {transferModal.data && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Vui lòng chuyển khoản trong vòng <strong>{transferModal.data.hold_hours} giờ</strong>.
                    Lễ tân sẽ xác nhận sau khi nhận được tiền.
                  </div>

                  {transferModal.data.qr_url && !transferModal.qrFailed && (
                    <div className="flex justify-center bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <img
                        src={transferModal.data.qr_url}
                        alt="Mã QR chuyển khoản"
                        onError={() => setTransferModal((current) => (
                          current ? { ...current, qrFailed: true } : current
                        ))}
                        className="w-48 h-48"
                      />
                    </div>
                  )}

                  {transferModal.data.bank_configured ? (
                    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Ngân hàng:</span>
                        <span className="font-bold text-slate-900">{transferModal.data.bank_name}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-slate-500">Số tài khoản:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{transferModal.data.account_no}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyText(transferModal.data.account_no);
                              setTransferModal((c) => (c ? {
                                ...c,
                                copyState: { field: 'account_no', status: ok ? 'copied' : 'failed' },
                              } : c));
                            }}
                            className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            {transferModal.copyState?.field === 'account_no'
                              ? (transferModal.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                              : 'Sao chép'}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Chủ tài khoản:</span>
                        <span className="font-bold text-slate-900 text-right">{transferModal.data.account_name}</span>
                      </div>
                      {(() => {
                        const displayAmount = Number(transferModal.data.pending_amount) > 0
                          ? Number(transferModal.data.pending_amount)
                          : Number(transferModal.data.remaining_amount || 0);
                        if (displayAmount <= 0) return null;
                        return (
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500">
                              {Number(transferModal.data.pending_amount) > 0 ? 'Số tiền chuyển:' : 'Số tiền còn lại:'}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-amber-600">
                                {displayAmount.toLocaleString()}₫
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await copyText(Math.round(displayAmount));
                                  setTransferModal((c) => (c ? {
                                    ...c,
                                    copyState: { field: 'amount', status: ok ? 'copied' : 'failed' },
                                  } : c));
                                }}
                                className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                              >
                                {transferModal.copyState?.field === 'amount'
                                  ? (transferModal.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                                  : 'Sao chép'}
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-slate-500">Nội dung CK:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-emerald-700">
                            {transferModal.data.transfer_content}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyText(transferModal.data.transfer_content);
                              setTransferModal((c) => (c ? {
                                ...c,
                                copyState: { field: 'ref', status: ok ? 'copied' : 'failed' },
                              } : c));
                            }}
                            className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            {transferModal.copyState?.field === 'ref'
                              ? (transferModal.copyState.status === 'copied' ? 'Đã chép' : 'Hãy chép thủ công')
                              : 'Sao chép'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      Chưa cấu hình tài khoản ngân hàng. Vui lòng thanh toán tại quầy hoặc liên hệ hotline.
                    </div>
                  )}

                  {transferModal.data.remaining_amount > 0 && (
                    <p className="text-xs text-slate-500 text-center">
                      Dư nợ còn lại ({Number(transferModal.data.remaining_amount).toLocaleString()}₫): thanh toán tại quầy hoặc liên hệ hotline.
                    </p>
                  )}

                  {canPayWithSepay(transferModal.data) && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      {sepayError && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                          {sepayError}
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={sepaySubmitting}
                        onClick={async () => {
                          clearSepayTimeout();
                          setSepaySubmitting(true);
                          setSepayError(null);
                          try {
                            const res = await bookingService.createSepayCheckout(transferModal.bookingId);
                            submitSepayCheckoutForm(res.data);
                            sepayTimeoutRef.current = setTimeout(() => {
                              setSepaySubmitting(false);
                              setSepayError(
                                'Nếu trang chưa chuyển, hãy tắt tiện ích chặn cửa sổ hoặc thử lại.'
                              );
                            }, 8000);
                          } catch (err) {
                            clearSepayTimeout();
                            setSepayError(
                              err?.response?.data?.message ||
                              'Không thể khởi tạo thanh toán qua SePay. Vui lòng thử lại.'
                            );
                            setSepaySubmitting(false);
                          }
                        }}
                        className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 text-sm transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {sepaySubmitting ? 'Đang chuyển sang SePay...' : 'Thanh toán qua SePay'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={closeTransferModal}
                className="w-full rounded-xl bg-slate-900 hover:bg-black text-white font-bold py-3 text-sm transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const EmptyState = ({ onNavigate }) => (
  <div className="text-center py-32 bg-white rounded-3xl border border-dashed border-gray-300 shadow-sm">
    <div className="mb-4 text-6xl drop-shadow-sm">🏨</div>
    <h3 className="text-xl font-bold text-gray-800 mb-2">Trống trải quá...</h3>
    <p className="text-gray-500 mb-8 max-w-xs mx-auto">Bạn chưa có lịch đặt phòng nào. Hãy chọn cho mình một căn phòng ưng ý nhé!</p>
    <button
      onClick={onNavigate}
      className="bg-amber-500 hover:bg-amber-600 text-white px-10 py-3.5 rounded-full font-bold transition shadow-lg shadow-amber-200 hover:scale-105 active:scale-95"
    >
      Tìm phòng ngay
    </button>
  </div>
);

export default MyBookings;
