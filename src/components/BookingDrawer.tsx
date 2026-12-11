import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Eye, Ticket, Trash2, X } from 'lucide-react';
import type { ArenaSeatSpec, BookingRecord } from '../types/arena';
import { ARENA_EVENTS, SEAT_MAP } from '../utils/arenaLayout';
import { downloadTicketPassPdf } from '../utils/ticketPdf';

interface BookingDrawerProps {
  isOpen: boolean;
  bookings: BookingRecord[];
  isLoadingBookings: boolean;
  onClose: () => void;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onPreviewSeatPov: (seat: ArenaSeatSpec) => void;
}

export const BookingDrawer: React.FC<BookingDrawerProps> = ({
  isOpen,
  bookings,
  isLoadingBookings,
  onClose,
  onCancelBooking,
  onPreviewSeatPov,
}) => {
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function handleCancel(bookingId: string) {
    setCancellingId(bookingId);
    try {
      await onCancelBooking(bookingId);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="My Stadium Tickets"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-40 flex justify-end bg-black/68"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            className="flex h-full w-full max-w-md flex-col border-l border-black/15 bg-[#f5f2eb] text-[#111318] shadow-2xl"
          >
            {/* Matte Carbon Drawer Header */}
            <div className="flex items-center justify-between border-b border-black/12 bg-[#12141a] px-6 py-4 text-[#f5f2eb]">
              <div className="flex items-center gap-2.5">
                <Ticket className="h-4 w-4 text-[#fb923c]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold tracking-wide uppercase">
                  My Tickets ({bookings.length})
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close my tickets drawer"
                className="rounded p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Warm Ivory Drawer Body */}
            <div className="arena-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {isLoadingBookings ? (
                <p className="py-10 text-center text-xs text-[#4b5263]">
                  Loading your tickets...
                </p>
              ) : bookings.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-bold text-[#0b0c10]">No active tickets yet</p>
                  <p className="mt-2 text-xs text-[#4b5263]">
                    Select a seat in the 3D stadium and click Book Seat to issue a pass.
                  </p>
                </div>
              ) : (
                bookings.map((bk) => {
                  const firstSeatSpec = bk.seatIds[0] ? SEAT_MAP.get(bk.seatIds[0]) : undefined;
                  return (
                    <div
                      key={bk.id}
                      className="overflow-hidden rounded-md border border-black/15 bg-white shadow-sm"
                    >
                      <div className="h-1.5 w-full bg-[#ea580c]" />
                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-display text-base font-bold tracking-wide text-[#0b0c10] uppercase">
                              {bk.eventTitle}
                            </p>
                            <p className="text-xs text-[#4b5263] font-mono-tabular">
                              {bk.eventDate} · {bk.confirmationCode}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-sm font-bold text-[#c2410c]">
                            ₹{bk.totalAmount.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4b5263]">
                          <span>
                            Pass Holder:{' '}
                            <span className="font-semibold text-[#111318]">{bk.customerName}</span>
                            {bk.deliveryMethod === 'will_call' ? ' · Will Call' : ' · Mobile Pass'}
                          </span>
                          {bk.emailVerified !== false && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-emerald-800 uppercase">
                              Verified
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 border-t border-dashed border-black/15 pt-2.5 text-xs text-[#2b303d]">
                          {bk.seats.map((s) => (
                            <div key={s.seatId} className="flex justify-between">
                              <span>
                                {s.sectionName} · Row {s.row} · Seat {s.seatNumber}
                              </span>
                              <span className="font-mono-tabular text-[#4b5263]">
                                ₹{s.price.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5">
                            {firstSeatSpec && (
                              <button
                                type="button"
                                onClick={() => {
                                  onPreviewSeatPov(firstSeatSpec);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1.5 rounded border border-black/18 bg-[#f5f2eb] px-3 py-1.5 text-xs font-semibold text-[#111318] hover:border-[#ea580c] transition-colors"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />
                                <span>View Seat POV</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const ev = ARENA_EVENTS.find((e) => e.id === bk.eventId);
                                downloadTicketPassPdf(bk, ev);
                              }}
                              aria-label={`Download PDF for ${bk.confirmationCode}`}
                              className="inline-flex items-center gap-1 rounded border border-black/18 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111318] hover:border-[#ea580c] transition-colors"
                            >
                              <Download className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={cancellingId === bk.id}
                            onClick={() => handleCancel(bk.id)}
                            className="ml-auto inline-flex items-center gap-1.5 rounded border border-rose-600/25 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {cancellingId === bk.id ? 'Cancelling...' : 'Cancel Ticket'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
