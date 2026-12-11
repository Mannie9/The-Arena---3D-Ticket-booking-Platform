export type SeatTier = 'courtside' | 'lower_bowl' | 'club_suites' | 'upper_level';

export type CameraViewMode = 'overview' | 'section' | 'seat_pov';

export type SeatStatus = 'available' | 'booked';

export interface ArenaEvent {
  id: string;
  homeTeam: string;
  awayTeam: string;
  title: string;
  dateLabel: string;
  tipoffTime: string;
  venue: string;
  league: string;
}

export interface ArenaSectionSpec {
  id: string;
  name: string;
  shortLabel: string;
  tier: SeatTier;
  tierLabel: string;
  basePrice: number;
  rows: string[];
  seatsPerRow: number;
  center: [number, number, number];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  /** Angle in radians around the arena center (0 = +X, PI/2 = +Z) */
  angleCenter: number;
  /** Angular span in radians */
  angleSpan: number;
  side: 'north' | 'south' | 'east' | 'west' | 'corner';
}

export interface ArenaSeatSpec {
  id: string;
  sectionId: string;
  sectionName: string;
  tier: SeatTier;
  tierLabel: string;
  row: string;
  seatNumber: number;
  price: number;
  position: [number, number, number];
  yaw: number;
  povEye: [number, number, number];
  povLookAt: [number, number, number];
  instanceIndex: number;
}

export interface SeatAvailability {
  seatId: string;
  status: SeatStatus;
  bookedBy?: string;
  bookingId?: string;
}

export interface BookingRecord {
  id: string;
  confirmationCode: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  seatIds: string[];
  seats: Array<{
    seatId: string;
    sectionId: string;
    sectionName: string;
    tier: SeatTier;
    tierLabel: string;
    row: string;
    seatNumber: number;
    price: number;
  }>;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryMethod?: 'mobile' | 'will_call';
  emailVerified?: boolean;
  verifiedAt?: string;
  verificationId?: string;
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
  status: 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface RequestBookingOtpPayload {
  eventId: string;
  seatIds: string[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryMethod: 'mobile' | 'will_call';
}

export interface RequestBookingOtpResponse {
  verificationId: string;
  maskedEmail: string;
  expiresAt: string;
  expiresInSeconds: number;
  deliveryChannel: 'brevo' | 'preview';
  previewOtp?: string;
}

export interface VerifyBookingOtpPayload {
  verificationId: string;
  otpCode: string;
}

export interface TierSummary {
  tier: SeatTier;
  label: string;
  minPrice: number;
  maxPrice: number;
  totalSeats: number;
  availableSeats: number;
  accentHex: string;
  description: string;
}
