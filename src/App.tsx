import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArenaViewport3D, type HoverTooltipInfo } from './components/ArenaViewport3D';
import { BookingDrawer } from './components/BookingDrawer';
import { HudOverlay } from './components/HudOverlay';
import { TicketBookingCard } from './components/TicketBookingCard';
import type {
  ArenaEvent,
  ArenaSeatSpec,
  BookingRecord,
  CameraViewMode,
  SeatTier,
  TierSummary,
} from './types/arena';
import {
  ARENA_EVENTS,
  SEAT_MAP,
  SECTION_MAP,
  computeTierSummaries,
  getSeatsForSection,
  getSeedBookedSeatIds,
} from './utils/arenaLayout';
import {
  deleteBooking,
  fetchBookings,
  fetchEvents,
  fetchEventSeats,
  requestBookingOtp,
  verifyBookingOtp,
} from './utils/apiClient';

export default function App() {
  const [events, setEvents] = useState<ArenaEvent[]>(ARENA_EVENTS);
  const [activeEventId, setActiveEventId] = useState<string>(ARENA_EVENTS[0].id);
  const [bookedSeatIds, setBookedSeatIds] = useState<Set<string>>(
    () => new Set(getSeedBookedSeatIds(ARENA_EVENTS[0].id)),
  );
  const [tierSummaries, setTierSummaries] = useState<TierSummary[]>(() =>
    computeTierSummaries(new Set(getSeedBookedSeatIds(ARENA_EVENTS[0].id))),
  );

  const [viewMode, setViewMode] = useState<CameraViewMode>('overview');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [tierFilter, setTierFilter] = useState<SeatTier | 'all'>('all');
  const [hoverInfo, setHoverInfo] = useState<HoverTooltipInfo | null>(null);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);
  const [ticketsDrawerOpen, setTicketsDrawerOpen] = useState(false);
  const [ticketCardOpen, setTicketCardOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const activeEvent = useMemo(
    () => events.find((e) => e.id === activeEventId) ?? events[0],
    [events, activeEventId],
  );

  const activeSection = useMemo(
    () => (activeSectionId ? SECTION_MAP.get(activeSectionId) ?? null : null),
    [activeSectionId],
  );

  const activeSeat = useMemo(
    () => (activeSeatId ? SEAT_MAP.get(activeSeatId) ?? null : null),
    [activeSeatId],
  );

  const selectedSeats = useMemo(
    () =>
      selectedSeatIds
        .map((id) => SEAT_MAP.get(id))
        .filter((s): s is ArenaSeatSpec => Boolean(s)),
    [selectedSeatIds],
  );

  const loadSeatsForEvent = useCallback(async (eventId: string) => {
    try {
      const data = await fetchEventSeats(eventId);
      setBookedSeatIds(new Set(data.bookedSeatIds));
      setTierSummaries(data.tierSummaries);
      setBannerError(null);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not sync live seat inventory.',
      );
    }
  }, []);

  const loadBookings = useCallback(async () => {
    setIsLoadingBookings(true);
    try {
      const list = await fetchBookings();
      setBookings(list);
    } catch {
      // Non-fatal
    } finally {
      setIsLoadingBookings(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents()
      .then((list) => {
        if (list.length > 0) setEvents(list);
      })
      .catch(() => {
        // Fallback to bundled events
      });
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    loadSeatsForEvent(activeEventId);
    setSelectedSeatIds([]);
    setActiveSeatId(null);
    setActiveSectionId(null);
    setViewMode('overview');
  }, [activeEventId, loadSeatsForEvent]);

  const handleSelectSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    setActiveSeatId(null);
    setHoverInfo(null);
    setViewMode('section');
  }, []);

  const handleSelectSeatForPov = useCallback((seat: ArenaSeatSpec) => {
    setActiveSectionId(seat.sectionId);
    setActiveSeatId(seat.id);
    setHoverInfo(null);
    setViewMode('seat_pov');
  }, []);

  const handleToggleSeatInCart = useCallback(
    (seatId: string) => {
      if (bookedSeatIds.has(seatId)) return;
      setSelectedSeatIds((prev) =>
        prev.includes(seatId)
          ? prev.filter((id) => id !== seatId)
          : prev.length >= 8
            ? prev
            : [...prev, seatId],
      );
    },
    [bookedSeatIds],
  );

  const handleReturnOverview = useCallback(() => {
    setViewMode('overview');
    setActiveSeatId(null);
    setHoverInfo(null);
  }, []);

  const handleReturnSection = useCallback(() => {
    if (activeSectionId) {
      setViewMode('section');
      setActiveSeatId(null);
      setHoverInfo(null);
    } else {
      setViewMode('overview');
    }
  }, [activeSectionId]);

  const handleRequestOtp = useCallback(
    async (payload: {
      customerName: string;
      customerEmail: string;
      customerPhone?: string;
      deliveryMethod: 'mobile' | 'will_call';
    }) => {
      setBannerError(null);
      return requestBookingOtp({
        eventId: activeEventId,
        seatIds: selectedSeatIds,
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        customerPhone: payload.customerPhone,
        deliveryMethod: payload.deliveryMethod,
      });
    },
    [activeEventId, selectedSeatIds],
  );

  const handleVerifyOtp = useCallback(
    async (payload: { verificationId: string; otpCode: string }) => {
      const res = await verifyBookingOtp(payload);
      const created = res.booking;

      setSelectedSeatIds([]);
      setBannerError(null);

      // Immediately apply authoritative booked seat state so UI and 3D canvas never show the seat as available
      setBookedSeatIds((prev) => {
        if (Array.isArray(res.bookedSeatIds)) {
          return new Set(res.bookedSeatIds);
        }
        const next = new Set(prev);
        created.seatIds.forEach((sid) => next.add(sid));
        return next;
      });

      if (Array.isArray(res.tierSummaries)) {
        setTierSummaries(res.tierSummaries);
      } else {
        setBookedSeatIds((current) => {
          setTierSummaries(computeTierSummaries(current));
          return current;
        });
      }

      setBookings((prev) => [
        created,
        ...prev.filter((b) => b.id !== created.id),
      ]);

      // Exit seat POV on the just-booked seat so it darkens to Reserved and cannot be re-booked
      if (activeSeatId && created.seatIds.includes(activeSeatId)) {
        setActiveSeatId(null);
        setViewMode(activeSectionId ? 'section' : 'overview');
      }

      await Promise.all([loadSeatsForEvent(activeEventId), loadBookings()]);
      return created;
    },
    [activeEventId, activeSeatId, activeSectionId, loadSeatsForEvent, loadBookings],
  );

  const handleOtpExpired = useCallback((reason?: string) => {
    setSelectedSeatIds([]);
    setActiveSeatId(null);
    setActiveSectionId(null);
    setHoverInfo(null);
    setViewMode('overview');
    setTicketCardOpen(false);
    setBannerError(
      reason ||
        '5-minute email verification window expired. Please select your seats and book from the start.',
    );
  }, []);

  const handleCancelBooking = useCallback(
    async (bookingId: string) => {
      const result = await deleteBooking(bookingId);
      if (result.eventId === activeEventId && Array.isArray(result.bookedSeatIds)) {
        setBookedSeatIds(new Set(result.bookedSeatIds));
      }
      if (result.eventId === activeEventId && Array.isArray(result.tierSummaries)) {
        setTierSummaries(result.tierSummaries);
      }
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
      await Promise.all([loadSeatsForEvent(result.eventId), loadBookings()]);
    },
    [activeEventId, loadSeatsForEvent, loadBookings],
  );

  const handlePreviewBookedSeatPov = useCallback((seat: ArenaSeatSpec) => {
    setActiveSectionId(seat.sectionId);
    setActiveSeatId(seat.id);
    setViewMode('seat_pov');
  }, []);

  // Keyboard navigation across stadium views and seats
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (ticketCardOpen || ticketsDrawerOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (viewMode === 'seat_pov') {
          handleReturnSection();
        } else if (viewMode === 'section') {
          handleReturnOverview();
        }
        return;
      }

      if (viewMode === 'seat_pov' && activeSeat) {
        const secSeats = getSeatsForSection(activeSeat.sectionId).filter(
          (s) => !bookedSeatIds.has(s.id) || s.id === activeSeat.id,
        );
        const idx = secSeats.findIndex((s) => s.id === activeSeat.id);
        if (idx === -1) return;

        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          const prev = secSeats[idx - 1];
          if (prev) handleSelectSeatForPov(prev);
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          const next = secSeats[idx + 1];
          if (next) handleSelectSeatForPov(next);
        } else if (
          e.key === 'ArrowUp' ||
          e.key === 'w' ||
          e.key === 'W' ||
          e.key === 'ArrowDown' ||
          e.key === 's' ||
          e.key === 'S'
        ) {
          const dir = e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' ? 1 : -1;
          const rows = activeSection?.rows ?? [];
          const rowIdx = rows.indexOf(activeSeat.row);
          const nextRow = rows[rowIdx + dir];
          if (nextRow) {
            const candidate =
              secSeats.find(
                (s) => s.row === nextRow && s.seatNumber === activeSeat.seatNumber,
              ) || secSeats.find((s) => s.row === nextRow);
            if (candidate) handleSelectSeatForPov(candidate);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    ticketCardOpen,
    ticketsDrawerOpen,
    viewMode,
    activeSeat,
    activeSection,
    bookedSeatIds,
    handleReturnSection,
    handleReturnOverview,
    handleSelectSeatForPov,
  ]);

  return (
    <main
      data-view-mode={viewMode}
      data-active-section={activeSectionId ?? ''}
      data-active-seat={activeSeatId ?? ''}
      className="relative h-screen w-screen overflow-hidden bg-[#0b0c10]"
    >
      <ArenaViewport3D
        event={activeEvent}
        viewMode={viewMode}
        activeSectionId={activeSectionId}
        activeSeatId={activeSeatId}
        selectedSeatIds={selectedSeatIds}
        bookedSeatIds={bookedSeatIds}
        tierFilter={tierFilter}
        onSelectSection={handleSelectSection}
        onSelectSeatForPov={handleSelectSeatForPov}
        onToggleSeatInCart={handleToggleSeatInCart}
        onHoverChange={setHoverInfo}
        onContextError={setBannerError}
      />

      {bannerError && (
        <div
          role="alert"
          className="fixed left-1/2 top-20 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-rose-500/40 bg-[#171219] px-4 py-2.5 text-xs font-medium text-rose-200 shadow-lg"
        >
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Dismiss notification"
            className="rounded px-1.5 py-0.5 text-rose-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      <HudOverlay
        events={events}
        activeEvent={activeEvent}
        viewMode={viewMode}
        activeSection={activeSection}
        activeSeat={activeSeat}
        selectedSeats={selectedSeats}
        bookedSeatIds={bookedSeatIds}
        tierSummaries={tierSummaries}
        tierFilter={tierFilter}
        bookingsCount={bookings.length}
        hoverInfo={hoverInfo}
        onSelectEvent={setActiveEventId}
        onTierFilterChange={setTierFilter}
        onSelectSection={handleSelectSection}
        onSelectSeatForPov={handleSelectSeatForPov}
        onToggleSeatInCart={handleToggleSeatInCart}
        onReturnOverview={handleReturnOverview}
        onReturnSection={handleReturnSection}
        onOpenTicketCard={() => {
          setBannerError(null);
          setTicketCardOpen(true);
        }}
        onOpenTickets={() => setTicketsDrawerOpen(true)}
      />

      <TicketBookingCard
        isOpen={ticketCardOpen}
        activeEvent={activeEvent}
        selectedSeats={selectedSeats}
        onClose={() => setTicketCardOpen(false)}
        onRemoveSeat={(id) => setSelectedSeatIds((prev) => prev.filter((s) => s !== id))}
        onRequestOtp={handleRequestOtp}
        onVerifyOtp={handleVerifyOtp}
        onOtpExpired={handleOtpExpired}
      />

      <BookingDrawer
        isOpen={ticketsDrawerOpen}
        bookings={bookings}
        isLoadingBookings={isLoadingBookings}
        onClose={() => setTicketsDrawerOpen(false)}
        onCancelBooking={handleCancelBooking}
        onPreviewSeatPov={handlePreviewBookedSeatPov}
      />
    </main>
  );
}
