import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import Navbar from '../components/Home/HomeNavabar';
import { bookingService } from '../services/bookingService';
import { formatDateOnly } from '../utils/dateOnly';

const MAX_AUTO_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

const SepayReturnPage = () => {
  const [searchParams] = useSearchParams();
  const invoice = String(searchParams.get('invoice') || '').trim();

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(invoice));
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState(invoice ? null : 'Thiếu mã hóa đơn thanh toán.');
  const [checkRun, setCheckRun] = useState(0);

  useEffect(() => {
    if (!invoice) return undefined;

    let cancelled = false;
    let timerId = null;

    const runAttempt = async (attempt) => {
      try {
        const response = await bookingService.getSepayPaymentResult(invoice);
        if (cancelled) return;

        const data = response?.data || null;
        setResult(data);
        setError(null);
        setLoading(false);

        if (data?.paymentStatus === 'PENDING' && attempt < MAX_AUTO_RETRIES) {
          setRetrying(true);
          timerId = setTimeout(() => {
            if (!cancelled) {
              runAttempt(attempt + 1);
            }
          }, RETRY_DELAY_MS);
        } else {
          setRetrying(false);
        }
      } catch (err) {
        if (cancelled) return;
        setLoading(false);
        setRetrying(false);
        setError(
          err?.response?.data?.message ||
          'Không thể kiểm tra trạng thái thanh toán. Vui lòng thử lại sau.'
        );
      }
    };

    runAttempt(0);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [invoice, checkRun]);

  const handleManualRecheck = () => {
    if (!invoice) return;
    setLoading(true);
    setError(null);
    setRetrying(false);
    setCheckRun((count) => count + 1);
  };

  const paymentStatus = result?.paymentStatus;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-lg px-4 pt-28 pb-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm space-y-6 text-center">
          {loading && !result ? (
            <div className="py-10 space-y-3">
              <RefreshCw className="mx-auto h-10 w-10 animate-spin text-amber-500" />
              <p className="text-sm font-semibold text-slate-700">
                Đang kiểm tra kết quả thanh toán từ hệ thống...
              </p>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
                <XCircle size={30} />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Không thể xác minh giao dịch</h1>
              <p className="text-sm text-red-600">{error}</p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {invoice && (
                  <button
                    type="button"
                    onClick={handleManualRecheck}
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Kiểm tra lại
                  </button>
                )}
                <Link
                  to="/my-bookings"
                  className="flex-1 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-black"
                >
                  Đơn của tôi
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {paymentStatus === 'PAID' && (
                <>
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={32} />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">Thanh toán thành công</h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Hệ thống đã ghi nhận khoản thanh toán cho đơn đặt phòng của bạn.
                    </p>
                  </div>
                </>
              )}

              {paymentStatus === 'FAILED' && (
                <>
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
                    <XCircle size={32} />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">Thanh toán chưa hoàn tất</h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Giao dịch đã bị hủy hoặc không thành công. Bạn có thể quay lại đơn của tôi để thanh toán lại.
                    </p>
                  </div>
                </>
              )}

              {paymentStatus === 'PENDING' && (
                <>
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                    <Clock size={32} />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">Đang chờ SePay xác nhận</h1>
                    <p className="mt-1 text-sm text-slate-600">
                      {retrying
                        ? 'Hệ thống đang tự động kiểm tra lại trạng thái giao dịch...'
                        : 'Giao dịch đang chờ SePay xác nhận. Nếu bạn đã chuyển tiền, vui lòng bấm Kiểm tra lại sau ít giây.'}
                    </p>
                  </div>
                </>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Đơn đặt phòng:</span>
                  <span className="font-bold text-slate-900">#{result.bookingId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Mã giao dịch:</span>
                  <span className="font-mono font-semibold text-slate-900">{result.invoiceNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Số tiền:</span>
                  <span className="font-bold text-amber-600">
                    {Number(result.amount || 0).toLocaleString('vi-VN')}₫
                  </span>
                </div>
                {result.paidAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Ngày ghi nhận:</span>
                    <span className="font-medium text-slate-800">{formatDateOnly(result.paidAt)}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {paymentStatus === 'PENDING' && (
                  <button
                    type="button"
                    disabled={retrying || loading}
                    onClick={handleManualRecheck}
                    className="flex-1 rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-700 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    {retrying ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
                  </button>
                )}
                <Link
                  to="/my-bookings"
                  className="flex-1 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-black"
                >
                  Đơn của tôi
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default SepayReturnPage;
