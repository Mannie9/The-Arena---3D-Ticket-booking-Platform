import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Download,
  Mail,
  ShieldCheck,
  Smartphone,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ArenaEvent,
  ArenaSeatSpec,
  BookingRecord,
  RequestBookingOtpResponse,
} from '../types/arena';
import { ApiClientError } from '../utils/apiClient';
import { getTicketGateLabel } from '../utils/ticketPassHelpers';
import { downloadTicketPassPdf } from '../utils/ticketPdf';

interface TicketBookingCardProps {
  isOpen: boolean;
  activeEvent: ArenaEvent;
  selectedSeats: ArenaSeatSpec[];
  onClose: () => void;
  onRemoveSeat: (seatId: string) => void;
  onRequestOtp: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    deliveryMethod: 'mobile' | 'will_call';
  }) => Promise<RequestBookingOtpResponse>;
  onVerifyOtp: (payload: {
    verificationId: string;
    otpCode: string;
  }) => Promise<BookingRecord>;
  onOtpExpired: (reason?: string) => void;
}

const BARCODE_BARS = [
  3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 1, 3, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 1, 3,
];

function isValidEmailInput(raw: string): boolean {
  const email = raw.trim();
  if (!email || email.length > 120 || email.includes('..')) return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
  if (!re.test(email)) return false;
  const tld = email.split('.').pop() || '';
  return /^[a-zA-Z]{2,}$/.test(tld);
}

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TicketBookingCard: React.FC<TicketBookingCardProps> = ({
  isOpen,
  activeEvent,
  selectedSeats,
  onClose,
  onRemoveSeat,
  onRequestOtp,
  onVerifyOtp,
  onOtpExpired,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<'mobile' | 'will_call'>('mobile');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [otpSession, setOtpSession] = useState<RequestBookingOtpResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [confirmedOrder, setConfirmedOrder] = useState<BookingRecord | null>(null);
  const [downloadedPdf, setDownloadedPdf] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSubmitError(null);
      setFieldErrors({});
      setOtpSession(null);
      setOtpCode('');
      setSecondsLeft(300);
      setConfirmedOrder(null);
      setDownloadedPdf(false);
    }
  }, [isOpen]);

  // Live 5-minute countdown timer while awaiting OTP verification
  useEffect(() => {
    if (!isOpen || !otpSession || confirmedOrder) return;

    const expiresAtMs = new Date(otpSession.expiresAt).getTime();
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        setOtpSession(null);
        setOtpCode('');
        onOtpExpired(
          '5-minute email verification window expired. Please select your seats and book from the start.',
        );
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, otpSession, confirmedOrder, onOtpExpired]);

  const displaySeats = confirmedOrder
    ? confirmedOrder.seats
    : selectedSeats.map((s) => ({
        seatId: s.id,
        sectionId: s.sectionId,
        sectionName: s.sectionName,
        tier: s.tier,
        tierLabel: s.tierLabel,
        row: s.row,
        seatNumber: s.seatNumber,
        price: s.price,
      }));

  const primarySeat = displaySeats[0];
  const subtotal = displaySeats.reduce((sum, s) => sum + s.price, 0);
  const serviceFee = confirmedOrder
    ? confirmedOrder.serviceFee
    : Math.round(subtotal * 0.08);
  const total = confirmedOrder ? confirmedOrder.totalAmount : subtotal + serviceFee;

  const holderPreview = confirmedOrder
    ? confirmedOrder.customerName
    : customerName.trim() || 'PASS HOLDER NAME';

  const gateLabel = getTicketGateLabel(primarySeat?.tier);

  const stubStatusLabel = confirmedOrder
    ? 'Verified & Confirmed'
    : otpSession
      ? `OTP · ${formatCountdown(secondsLeft)}`
      : 'Pending Email OTP';

  async function handleRequestOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: { name?: string; email?: string } = {};
    const trimmedName = customerName.trim();
    const trimmedEmail = customerEmail.trim();

    if (trimmedName.length < 2) {
      nextErrors.name = 'Enter your full name (at least 2 characters).';
    }
    if (!isValidEmailInput(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address for OTP verification.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const session = await onRequestOtp({
        customerName: trimmedName,
        customerEmail: trimmedEmail,
        customerPhone: customerPhone.trim() || undefined,
        deliveryMethod,
      });
      setOtpSession(session);
      setOtpCode('');
      setSecondsLeft(session.expiresInSeconds || 300);
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) {
        setFieldErrors({
          name: err.fields.customerName,
          email: err.fields.customerEmail,
        });
      }
      setSubmitError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!otpSession) return;
    setSubmitError(null);

    const cleanedOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setSubmitError('Enter the 6-digit numeric OTP sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onVerifyOtp({
        verificationId: otpSession.verificationId,
        otpCode: cleanedOtp,
      });
      setConfirmedOrder(created);
      setOtpSession(null);
      setOtpCode('');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.code === 'OTP_EXPIRED' || err.code === 'OTP_NOT_FOUND' || err.status === 410)
      ) {
        setOtpSession(null);
        setOtpCode('');
        onOtpExpired(err.message);
        return;
      }
      setSubmitError(err instanceof Error ? err.message : 'Unable to verify OTP.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEvent.venue} Ticket Pass Booking`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/78 p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96, rotateX: 6 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="relative my-auto w-full max-w-3xl overflow-hidden rounded-lg border border-black/20 bg-[#f4f1ea] text-[#111318] shadow-2xl"
          >
            {/* Solid copper-vermilion box-office top edge */}
            <div className="h-1.5 w-full bg-[#ea580c]" />

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket booking card"
              className="absolute right-3.5 top-4 z-20 rounded border border-white/15 bg-[#1a1d26] p-1.5 text-slate-300 hover:border-[#ea580c] hover:text-white transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-[1.6fr_1px_1fr]">
              {/* LEFT IVORY PAPER PASS */}
              <div className="p-6 sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold tracking-widest text-[#c2410c] uppercase">
                    <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeEvent.venue} · Official Match Pass</span>
                  </div>
                </div>

                <h2 className="font-display mt-1.5 text-3xl font-bold tracking-wide text-[#0b0c10] uppercase">
                  {activeEvent.homeTeam}{' '}
                  <span className="text-[#ea580c]">vs</span> {activeEvent.awayTeam}
                </h2>
                <p className="mt-0.5 text-xs text-[#4b5263] font-mono-tabular">
                  {activeEvent.dateLabel} · {activeEvent.tipoffTime} · {activeEvent.venue}
                </p>

                {displaySeats.length === 0 ? (
                  <div className="mt-6 rounded border border-black/15 bg-black/5 p-5 text-center">
                    <p className="text-sm font-semibold text-[#111318]">No seats selected</p>
                    <p className="mt-1 text-xs text-[#4b5263]">
                      Select an available seat in the 3D stadium to issue a ticket pass.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="mt-4 space-y-2">
                      {displaySeats.map((seat) => (
                        <div
                          key={seat.seatId}
                          className="flex items-center justify-between rounded border border-black/15 bg-white/75 px-3.5 py-2.5"
                        >
                          <div className="grid grid-cols-3 gap-4 text-xs sm:gap-6">
                            <div>
                              <span className="block text-[10px] font-semibold tracking-wider text-[#646b7d] uppercase">
                                Section
                              </span>
                              <span className="font-semibold text-[#111318]">
                                {seat.sectionName}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] font-semibold tracking-wider text-[#646b7d] uppercase">
                                Row / Seat
                              </span>
                              <span className="font-mono-tabular font-semibold text-[#111318]">
                                {seat.row} · #{seat.seatNumber}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] font-semibold tracking-wider text-[#646b7d] uppercase">
                                Tier
                              </span>
                              <span className="font-semibold text-[#c2410c]">{seat.tierLabel}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-tabular text-sm font-bold text-[#111318]">
                              ₹{seat.price.toLocaleString()}
                            </span>
                            {!confirmedOrder && !otpSession && (
                              <button
                                type="button"
                                onClick={() => onRemoveSeat(seat.seatId)}
                                aria-label={`Remove ${seat.sectionName} Row ${seat.row} Seat ${seat.seatNumber}`}
                                className="rounded p-1 text-[#646b7d] hover:bg-black/8 hover:text-rose-600 transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {confirmedOrder ? (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className="mt-5 space-y-4"
                      >
                        <div className="relative overflow-hidden rounded border border-emerald-700/30 bg-emerald-50 p-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-emerald-800">
                              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                              <span className="text-sm font-bold text-[#0b0c10]">
                                Email Verified &amp; Ticket Issued
                              </span>
                            </div>

                            <motion.span
                              initial={{ scale: 1.9, opacity: 0, rotate: -14 }}
                              animate={{ scale: 1, opacity: 1, rotate: -6 }}
                              transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.08 }}
                              className="rounded border-2 border-emerald-700 px-2 py-0.5 font-mono-tabular text-[10px] font-bold tracking-widest text-emerald-800 uppercase"
                            >
                              ADMIT ONE
                            </motion.span>
                          </div>
                          <p className="mt-1.5 text-xs text-emerald-950/80">
                            Pass &amp; PDF copy sent via{' '}
                            <span className="font-semibold text-[#0b0c10]">
                              {confirmedOrder.deliveryMethod === 'will_call'
                                ? 'Box Office Will Call'
                                : 'Mobile Wallet Pass'}
                            </span>{' '}
                            to verified email{' '}
                            <span className="font-semibold text-[#0b0c10]">
                              {confirmedOrder.customerEmail}
                            </span>
                            .
                          </p>
                        </div>

                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              downloadTicketPassPdf(confirmedOrder, activeEvent);
                              setDownloadedPdf(true);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-2 rounded border border-black/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#111318] hover:border-[#ea580c] hover:bg-black/5 transition-colors"
                          >
                            <Download className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />
                            <span>
                              {downloadedPdf ? 'Ticket PDF Downloaded' : 'Download Ticket PDF'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 rounded bg-[#ea580c] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#dc4e07] transition-colors"
                          >
                            Back to Arena
                          </button>
                        </div>
                      </motion.div>
                    ) : otpSession ? (
                      <form onSubmit={handleVerifyOtpSubmit} noValidate className="mt-5 space-y-3.5">
                        <div className="rounded border border-[#ea580c]/30 bg-white p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#0b0c10]">
                              <Mail className="h-4 w-4 text-[#ea580c]" aria-hidden="true" />
                              <span>Verify Email OTP ({otpSession.maskedEmail})</span>
                            </div>
                            <div
                              data-testid="otp-countdown"
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono-tabular text-xs font-bold ${
                                secondsLeft <= 60
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-[#12141a] text-[#f4f1ea]'
                              }`}
                            >
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span>{formatCountdown(secondsLeft)}</span>
                            </div>
                          </div>

                          <p className="text-xs text-[#4b5263]">
                            Enter the 6-digit verification code within 5 minutes. If the timer expires, booking resets from the start.
                          </p>

                          {otpSession.deliveryChannel === 'preview' && otpSession.previewOtp && (
                            <div className="rounded border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                              SMTP email credentials are not configured in <code className="font-mono-tabular">.env</code>. Sandbox verification OTP:{' '}
                              <span
                                data-testid="preview-otp-code"
                                className="font-mono-tabular font-bold tracking-wider text-[#c2410c]"
                              >
                                {otpSession.previewOtp}
                              </span>
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="booking-otp-input"
                              className="block text-[11px] font-bold tracking-wide text-[#3b4150] uppercase"
                            >
                              6-Digit Email Verification OTP
                            </label>
                            <input
                              id="booking-otp-input"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={otpCode}
                              onChange={(e) =>
                                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                              }
                              placeholder="Enter 6-digit OTP"
                              className="mt-1 w-full rounded border border-black/25 bg-[#faf8f4] px-3 py-2.5 text-center font-mono-tabular text-lg font-bold tracking-[0.45em] text-[#0b0c10] placeholder:text-xs placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
                            />
                          </div>
                        </div>

                        {submitError && (
                          <div
                            role="alert"
                            className="rounded border border-rose-600/35 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                          >
                            {submitError}
                          </div>
                        )}

                        <div className="flex gap-2.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setOtpSession(null);
                              setOtpCode('');
                              setSubmitError(null);
                            }}
                            className="rounded border border-black/20 bg-white px-4 py-3 text-xs font-semibold text-[#111318] hover:bg-black/5 disabled:opacity-50 transition-colors"
                          >
                            Edit Email
                          </button>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="flex-1 inline-flex items-center justify-center gap-2 rounded bg-[#ea580c] px-4 py-3 text-sm font-bold text-white hover:bg-[#dc4e07] disabled:opacity-50 transition-colors"
                          >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {submitting
                                ? 'Verifying OTP...'
                                : `Verify OTP & Issue Pass · ₹${total.toLocaleString()}`}
                            </span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={handleRequestOtpSubmit} noValidate className="mt-5 space-y-3.5">
                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="ticket-holder-name"
                              className="block text-[11px] font-bold tracking-wide text-[#3b4150] uppercase"
                            >
                              Pass Holder Name
                            </label>
                            <input
                              id="ticket-holder-name"
                              type="text"
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              placeholder="Mridul Sharma"
                              className="mt-1 w-full rounded border border-black/20 bg-white px-3 py-2 text-sm text-[#111318] placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
                            />
                            {fieldErrors.name && (
                              <p className="mt-1 text-xs font-medium text-rose-700">
                                {fieldErrors.name}
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="ticket-holder-email"
                              className="block text-[11px] font-bold tracking-wide text-[#3b4150] uppercase"
                            >
                              Email Address (OTP Required)
                            </label>
                            <input
                              id="ticket-holder-email"
                              type="email"
                              value={customerEmail}
                              onChange={(e) => setCustomerEmail(e.target.value)}
                              placeholder="fan@domain.com"
                              className="mt-1 w-full rounded border border-black/20 bg-white px-3 py-2 text-sm text-[#111318] placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
                            />
                            {fieldErrors.email && (
                              <p className="mt-1 text-xs font-medium text-rose-700">
                                {fieldErrors.email}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="ticket-holder-phone"
                              className="block text-[11px] font-bold tracking-wide text-[#3b4150] uppercase"
                            >
                              Phone (Optional)
                            </label>
                            <input
                              id="ticket-holder-phone"
                              type="tel"
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="+91 98200 12345"
                              className="mt-1 w-full rounded border border-black/20 bg-white px-3 py-2 text-sm text-[#111318] placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
                            />
                          </div>

                          <div>
                            <span className="block text-[11px] font-bold tracking-wide text-[#3b4150] uppercase">
                              Pass Delivery
                            </span>
                            <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-black/20 bg-white p-1">
                              <button
                                type="button"
                                onClick={() => setDeliveryMethod('mobile')}
                                className={`rounded px-2 py-1.5 text-xs font-semibold transition-colors ${
                                  deliveryMethod === 'mobile'
                                    ? 'bg-[#12141a] text-white'
                                    : 'text-[#4b5263] hover:text-[#111318]'
                                }`}
                              >
                                Mobile Pass
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeliveryMethod('will_call')}
                                className={`rounded px-2 py-1.5 text-xs font-semibold transition-colors ${
                                  deliveryMethod === 'will_call'
                                    ? 'bg-[#12141a] text-white'
                                    : 'text-[#4b5263] hover:text-[#111318]'
                                }`}
                              >
                                Will Call
                              </button>
                            </div>
                          </div>
                        </div>

                        {submitError && (
                          <div
                            role="alert"
                            className="rounded border border-rose-600/35 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                          >
                            {submitError}
                          </div>
                        )}

                        <div className="flex items-center justify-between border-t border-black/15 pt-3.5 text-xs text-[#4b5263]">
                          <span>
                            Subtotal ₹{subtotal.toLocaleString()} + Fee ₹{serviceFee.toLocaleString()}
                          </span>
                          <span className="font-mono-tabular text-base font-bold text-[#0b0c10]">
                            Total ₹{total.toLocaleString()}
                          </span>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full inline-flex items-center justify-center gap-2 rounded bg-[#ea580c] px-4 py-3 text-sm font-bold text-white hover:bg-[#dc4e07] disabled:opacity-50 transition-colors"
                        >
                          <Mail className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {submitting
                              ? 'Sending Verification OTP...'
                              : `Send Verification OTP · ₹${total.toLocaleString()}`}
                          </span>
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>

              {/* PERFORATED TEAR LINE WITH PUNCH-OUT NOTCHES */}
              <div className="relative hidden md:block border-l border-dashed border-black/25 bg-[#12141a]">
                <div className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-[#090a0e]" />
                <div className="absolute -bottom-3 -left-3 h-6 w-6 rounded-full bg-[#090a0e]" />
              </div>

              {/* RIGHT MATTE CARBON TICKET STUB */}
              <div className="flex flex-col justify-between bg-[#12141a] p-6 text-slate-100 border-t border-dashed border-white/20 md:border-t-0">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pr-7">
                    <span className="text-[11px] font-semibold tracking-wider text-[#fb923c] uppercase">
                      {gateLabel}
                    </span>
                    <Smartphone className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </div>

                  <div>
                    <p className="text-[10px] tracking-wider text-slate-400 uppercase">
                      Pass Holder
                    </p>
                    <p className="font-display mt-0.5 truncate text-xl font-bold tracking-wide text-white uppercase">
                      {holderPreview}
                    </p>
                  </div>

                  {primarySeat && (
                    <div className="grid grid-cols-3 gap-2 rounded border border-white/12 bg-[#0b0c10] p-3 text-center">
                      <div>
                        <span className="block text-[10px] text-slate-400 uppercase">Sec</span>
                        <span className="font-mono-tabular text-sm font-bold text-white">
                          {primarySeat.sectionId}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400 uppercase">Row</span>
                        <span className="font-mono-tabular text-sm font-bold text-white">
                          {primarySeat.row}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400 uppercase">Seat</span>
                        <span className="font-mono-tabular text-sm font-bold text-[#fb923c]">
                          {primarySeat.seatNumber}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex justify-between">
                      <span>Seats</span>
                      <span className="font-mono-tabular text-slate-200">
                        {displaySeats.length}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Value</span>
                      <span className="font-mono-tabular font-semibold text-white">
                        ₹{total.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Status</span>
                      <span
                        className={`font-semibold font-mono-tabular ${
                          confirmedOrder ? 'text-emerald-400' : 'text-[#fb923c]'
                        }`}
                      >
                        {stubStatusLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Crisp Ticket Barcode Footer */}
                <div className="mt-6 border-t border-white/10 pt-4 text-center">
                  <motion.div
                    key={confirmedOrder ? confirmedOrder.confirmationCode : 'preview'}
                    initial={confirmedOrder ? { scale: 0.94, opacity: 0.6 } : false}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    aria-hidden="true"
                    className="mx-auto flex h-11 items-end justify-center gap-[3px] rounded bg-[#f4f1ea] px-3 py-2"
                  >
                    {BARCODE_BARS.map((w, idx) => (
                      <span
                        key={idx}
                        style={{ width: `${w * 2}px` }}
                        className="h-full bg-[#0b0c10]"
                      />
                    ))}
                  </motion.div>
                  <p className="font-mono-tabular mt-2 text-[11px] tracking-widest text-slate-300">
                    {confirmedOrder ? confirmedOrder.confirmationCode : 'MATCH-PASS-PREVIEW'}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
