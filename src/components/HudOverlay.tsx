import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  RotateCcw,
  Ticket,
} from 'lucide-react';
import type {
  ArenaEvent,
  ArenaSeatSpec,
  ArenaSectionSpec,
  CameraViewMode,
  SeatTier,
  TierSummary,
} from '../types/arena';
import { TIER_CONFIG, getSeatsForSection } from '../utils/arenaLayout';
import type { HoverTooltipInfo } from './ArenaViewport3D';

interface HudOverlayProps {
  events: ArenaEvent[];
  activeEvent: ArenaEvent;
  viewMode: CameraViewMode;
  activeSection: ArenaSectionSpec | null;
  activeSeat: ArenaSeatSpec | null;
  selectedSeats: ArenaSeatSpec[];
  bookedSeatIds: Set<string>;
  tierSummaries: TierSummary[];
  tierFilter: SeatTier | 'all';
  bookingsCount: number;
  hoverInfo: HoverTooltipInfo | null;
  onSelectEvent: (eventId: string) => void;
  onTierFilterChange: (tier: SeatTier | 'all') => void;
  onSelectSection: (sectionId: string) => void;
  onSelectSeatForPov: (seat: ArenaSeatSpec) => void;
  onToggleSeatInCart: (seatId: string) => void;
  onReturnOverview: () => void;
  onReturnSection: () => void;
  onOpenTicketCard: () => void;
  onOpenTickets: () => void;
}

const FEATURED_SECTIONS: Array<{ tier: SeatTier; sectionId: string; label: string }> = [
  { tier: 'courtside', sectionId: 'CS-S', label: 'Courtside South' },
  { tier: 'lower_bowl', sectionId: '102', label: 'Section 102' },
  { tier: 'club_suites', sectionId: 'S202', label: 'Suite 202' },
  { tier: 'upper_level', sectionId: '302', label: 'Section 302' },
];

export const HudOverlay: React.FC<HudOverlayProps> = ({
  events,
  activeEvent,
  viewMode,
  activeSection,
  activeSeat,
  selectedSeats,
  bookedSeatIds,
  tierSummaries,
  tierFilter,
  bookingsCount,
  hoverInfo,
  onSelectEvent,
  onTierFilterChange,
  onSelectSection,
  onSelectSeatForPov,
  onToggleSeatInCart,
  onReturnOverview,
  onReturnSection,
  onOpenTicketCard,
  onOpenTickets,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    if (viewMode !== 'overview') {
      setDockCollapsed(false);
    }
  }, [viewMode]);

  const selectedIdsSet = new Set(selectedSeats.map((s) => s.id));
  const cartSubtotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  const activeSectionSeats = activeSection ? getSeatsForSection(activeSection.id) : [];
  const activeSectionAvailable = activeSectionSeats.filter(
    (s) => !bookedSeatIds.has(s.id),
  );
  const totalAvailable = tierSummaries.reduce((sum, t) => sum + t.availableSeats, 0);

  const isSeatInCart = activeSeat ? selectedIdsSet.has(activeSeat.id) : false;

  const activeSeatIdx =
    activeSeat && activeSectionAvailable.length > 0
      ? activeSectionAvailable.findIndex((s) => s.id === activeSeat.id)
      : -1;

  const prevAvailableSeat =
    activeSeatIdx > 0 ? activeSectionAvailable[activeSeatIdx - 1] : null;
  const nextAvailableSeat =
    activeSeatIdx >= 0 && activeSeatIdx < activeSectionAvailable.length - 1
      ? activeSectionAvailable[activeSeatIdx + 1]
      : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Bar — Warm Ivory Box-Office Header matching Ticket Pass Aesthetic */}
      <header className="pointer-events-auto flex items-center justify-between gap-6 border-b border-black/15 bg-[#f5f2eb]/96 px-5 py-2.5 text-[#111318] shadow-sm sm:px-6">
        {/* Zone 1: Single-line Stadium Wordmark + Clean Unboxed Match Summary */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onReturnOverview}
            className="font-display text-xl font-bold tracking-wider text-[#0b0c10] uppercase whitespace-nowrap shrink-0 hover:text-[#ea580c] transition-colors focus-visible:outline-2 focus-visible:outline-[#ea580c]"
          >
            {activeEvent.venue}
          </button>
          <span className="hidden lg:inline text-black/20" aria-hidden="true">
            /
          </span>
          <p className="hidden lg:block truncate text-xs text-[#4b5263] font-mono-tabular">
            <span className="font-semibold text-[#111318]">{activeEvent.homeTeam}</span>{' '}
            <span className="text-[#ea580c] font-semibold">vs</span>{' '}
            <span className="font-semibold text-[#111318]">{activeEvent.awayTeam}</span>
            {' · '}
            {viewMode === 'overview'
              ? `${totalAvailable.toLocaleString()} seats open`
              : viewMode === 'section' && activeSection
                ? `${activeSection.name} (${activeSectionAvailable.length}/${activeSectionSeats.length} open)`
                : activeSeat
                  ? `${activeSeat.sectionName} · Row ${activeSeat.row} Seat ${activeSeat.seatNumber}`
                  : ''}
          </p>
        </div>

        {/* Zone 2: Indian Stadium & Matchup Selector */}
        <div className="flex items-center gap-2 min-w-0">
          <label htmlFor="stadium-fixture-select" className="sr-only">
            Select Indian stadium and matchup
          </label>
          <select
            id="stadium-fixture-select"
            value={activeEvent.id}
            onChange={(e) => onSelectEvent(e.target.value)}
            className="max-w-[240px] sm:max-w-[430px] rounded border border-black/18 bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] shadow-xs focus:border-[#ea580c] focus:outline-none"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.venue} — {ev.title} ({ev.dateLabel})
              </option>
            ))}
          </select>
        </div>

        {/* Zone 3: My Tickets Action (Back navigation lives cleanly in bottom dock) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTickets}
            className="inline-flex items-center gap-1.5 rounded bg-[#12141a] px-4 py-2 text-xs font-semibold text-[#f5f2eb] whitespace-nowrap shrink-0 hover:bg-[#ea580c] transition-colors focus-visible:outline-2 focus-visible:outline-[#ea580c]"
          >
            <Ticket className="h-3.5 w-3.5 text-[#fb923c]" aria-hidden="true" />
            <span>My Tickets{bookingsCount > 0 ? ` (${bookingsCount})` : ''}</span>
          </button>
        </div>
      </header>

      {/* Center stays 100% open for the 3D arena */}
      <div className="flex-1" />

      {/* Warm Ivory Floating Hover Tooltip */}
      {hoverInfo && (
        <div
          role="status"
          aria-live="polite"
          style={{
            left: `${Math.min(Math.max(hoverInfo.x + 16, 16), window.innerWidth - 250)}px`,
            top: `${Math.min(Math.max(hoverInfo.y - 12, 68), window.innerHeight - 130)}px`,
          }}
          className="pointer-events-none fixed z-30 min-w-[210px] rounded border border-black/15 bg-[#f5f2eb]/98 px-3.5 py-2.5 text-[#111318] shadow-xl"
        >
          {hoverInfo.kind === 'section' && hoverInfo.section && (
            <>
              <p className="text-[11px] font-bold tracking-wide text-[#c2410c] uppercase">
                {hoverInfo.section.tierLabel}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#0b0c10]">
                {hoverInfo.section.name}
              </p>
              <p className="mt-1 text-xs text-[#4b5263] font-mono-tabular">
                From ₹{hoverInfo.section.basePrice.toLocaleString()} · Click to inspect
              </p>
            </>
          )}
          {hoverInfo.kind === 'seat' && hoverInfo.seat && (
            <>
              <p className="text-[11px] font-bold tracking-wide text-[#c2410c] uppercase">
                {hoverInfo.seat.sectionName}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#0b0c10]">
                Row {hoverInfo.seat.row} · Seat {hoverInfo.seat.seatNumber}
              </p>
              <p className="mt-1 text-xs font-mono-tabular text-[#4b5263]">
                ₹{hoverInfo.seat.price.toLocaleString()} ·{' '}
                <span
                  className={
                    hoverInfo.isBooked
                      ? 'font-semibold text-rose-700'
                      : 'font-semibold text-emerald-700'
                  }
                >
                  {hoverInfo.isBooked ? 'Reserved' : 'Available'}
                </span>
                {!hoverInfo.isBooked ? ' · Click POV / Shift+Click Add' : ''}
              </p>
            </>
          )}
        </div>
      )}

      {/* Unified Warm Ivory & Carbon Bottom Control Dock */}
      <div className="pointer-events-auto px-4 pb-4 sm:px-6 sm:pb-5 flex justify-center">
        {dockCollapsed ? (
          <button
            type="button"
            onClick={() => setDockCollapsed(false)}
            aria-expanded={false}
            className="inline-flex items-center gap-2 rounded-md border border-black/15 bg-[#f5f2eb]/96 px-4 py-2 text-xs font-semibold text-[#111318] shadow-lg hover:border-[#ea580c] transition-colors"
          >
            <ChevronUp className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />
            <span>Arena Controls</span>
          </button>
        ) : (
          <div className="w-full max-w-[1200px] rounded-md border border-black/15 bg-[#f5f2eb]/96 px-4 py-2.5 text-[#111318] shadow-[0_14px_38px_rgba(0,0,0,0.45)]">
            {viewMode === 'overview' && (
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                {/* Tier Filter Tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTierFilterChange('all')}
                    className={`rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      tierFilter === 'all'
                        ? 'bg-[#12141a] text-[#f5f2eb]'
                        : 'bg-[#e7e1d6] text-[#2b303d] hover:bg-[#ddd5c7] hover:text-[#0b0c10]'
                    }`}
                  >
                    All Tiers
                  </button>
                  {tierSummaries.map((t) => {
                    const active = tierFilter === t.tier;
                    const swatchColor = TIER_CONFIG[t.tier].seatHex;
                    return (
                      <button
                        key={t.tier}
                        type="button"
                        onClick={() => onTierFilterChange(t.tier)}
                        className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-[#12141a] text-[#f5f2eb]'
                            : 'bg-[#e7e1d6] text-[#2b303d] hover:bg-[#ddd5c7] hover:text-[#0b0c10]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: swatchColor }}
                          className="h-2.5 w-2.5 rounded-[2px] border border-black/25 shrink-0"
                        />
                        <span className="font-mono-tabular">
                          {t.label} · ₹{t.minPrice}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Section Jumps + Book CTA + Collapse */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {FEATURED_SECTIONS.filter(
                    (fs) => tierFilter === 'all' || fs.tier === tierFilter,
                  ).map((fs) => (
                    <button
                      key={fs.sectionId}
                      type="button"
                      onClick={() => onSelectSection(fs.sectionId)}
                      className="rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111318] whitespace-nowrap shrink-0 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                    >
                      {fs.label}
                    </button>
                  ))}

                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={onOpenTicketCard}
                      className="inline-flex items-center gap-1.5 rounded bg-[#ea580c] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#dc4e07] transition-colors"
                    >
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-tabular">
                        Book Seat ({selectedSeats.length}) · ₹{cartSubtotal.toLocaleString()}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDockCollapsed(true)}
                    aria-label="Collapse bottom controls"
                    className="ml-1 rounded border border-black/15 bg-white p-1.5 text-[#4b5263] hover:border-black/30 hover:text-[#111318] transition-colors"
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {viewMode === 'section' && activeSection && (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={onReturnOverview}
                    className="inline-flex items-center gap-1.5 rounded bg-[#12141a] px-3.5 py-2 text-xs font-semibold text-[#f5f2eb] whitespace-nowrap shrink-0 hover:bg-[#ea580c] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0b0c10] truncate">
                      {activeSection.name} ·{' '}
                      <span className="text-[#c2410c]">{activeSection.tierLabel}</span>
                    </p>
                    <p className="text-xs text-[#4b5263] font-mono-tabular truncate">
                      {activeSectionAvailable.length} of {activeSectionSeats.length} seats
                      available · Click seat for POV · Shift+Click to quick-add
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSectionAvailable[0] && (
                    <button
                      type="button"
                      onClick={() => onSelectSeatForPov(activeSectionAvailable[0])}
                      className="inline-flex items-center gap-1.5 rounded border border-black/18 bg-white px-3.5 py-2 text-xs font-semibold text-[#111318] whitespace-nowrap shrink-0 hover:border-[#ea580c] hover:text-[#c2410c] transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />
                      <span>
                        Preview Row {activeSectionAvailable[0].row} Seat{' '}
                        {activeSectionAvailable[0].seatNumber}
                      </span>
                    </button>
                  )}

                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={onOpenTicketCard}
                      className="inline-flex items-center gap-1.5 rounded bg-[#ea580c] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#dc4e07] transition-colors"
                    >
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-tabular">
                        Book Seat ({selectedSeats.length}) · ₹{cartSubtotal.toLocaleString()}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'seat_pov' && activeSeat && (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={onReturnSection}
                    className="inline-flex items-center gap-1.5 rounded bg-[#12141a] px-3.5 py-2 text-xs font-semibold text-[#f5f2eb] whitespace-nowrap shrink-0 hover:bg-[#ea580c] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeSection ? `Back to ${activeSection.shortLabel}` : 'Back'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnOverview}
                    className="inline-flex items-center gap-1.5 rounded border border-black/18 bg-white px-3 py-2 text-xs font-semibold text-[#2b303d] whitespace-nowrap shrink-0 hover:border-[#ea580c] hover:text-[#111318] transition-colors"
                    title="Return to Arena Overview"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Overview</span>
                  </button>
                  <div className="min-w-0 pl-1">
                    <p className="text-sm font-bold text-[#0b0c10] truncate">
                      {activeSeat.sectionName} · Row {activeSeat.row} · Seat{' '}
                      {activeSeat.seatNumber}
                    </p>
                    <p className="text-xs text-[#4b5263] font-mono-tabular truncate">
                      {TIER_CONFIG[activeSeat.tier].label} · ₹
                      {activeSeat.price.toLocaleString()} · Drag look · Scroll zoom · Arrows step seats
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={!prevAvailableSeat}
                      onClick={() => prevAvailableSeat && onSelectSeatForPov(prevAvailableSeat)}
                      aria-label="Previous available seat"
                      className="rounded border border-black/18 bg-white p-2 text-[#111318] hover:border-[#ea580c] disabled:opacity-35 transition-colors"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!nextAvailableSeat}
                      onClick={() => nextAvailableSeat && onSelectSeatForPov(nextAvailableSeat)}
                      aria-label="Next available seat"
                      className="rounded border border-black/18 bg-white p-2 text-[#111318] hover:border-[#ea580c] disabled:opacity-35 transition-colors"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {bookedSeatIds.has(activeSeat.id) ? (
                    <span className="rounded border border-black/15 bg-black/8 px-3.5 py-2 text-xs font-bold text-[#4b5263] uppercase tracking-wider whitespace-nowrap shrink-0">
                      Reserved Seat
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleSeatInCart(activeSeat.id)}
                        className={`rounded px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          isSeatInCart
                            ? 'border border-[#ea580c] bg-[#ea580c]/12 text-[#c2410c]'
                            : 'border border-black/18 bg-white text-[#111318] hover:border-[#ea580c]'
                        }`}
                      >
                        {isSeatInCart ? 'Remove Seat' : 'Add to Selection'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isSeatInCart) {
                            onToggleSeatInCart(activeSeat.id);
                          }
                          onOpenTicketCard();
                        }}
                        className="inline-flex items-center gap-1.5 rounded bg-[#ea580c] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#dc4e07] transition-colors"
                      >
                        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono-tabular">
                          Book Seat{selectedSeats.length > 1 ? `s (${selectedSeats.length})` : ''} · ₹
                          {(isSeatInCart
                            ? cartSubtotal
                            : cartSubtotal + activeSeat.price
                          ).toLocaleString()}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
