import type {
  ArenaEvent,
  BookingRecord,
  RequestBookingOtpPayload,
  RequestBookingOtpResponse,
  TierSummary,
  VerifyBookingOtpPayload,
} from '../types/arena';

export interface EventSeatsResponse {
  event: ArenaEvent;
  bookedSeatIds: string[];
  tierSummaries: TierSummary[];
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  fields?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      data.error || `Request failed (${res.status})`,
      res.status,
      data.code,
      data.fields,
    );
  }
  return data as T;
}

export async function fetchEvents(): Promise<ArenaEvent[]> {
  const res = await fetch('/api/events', { cache: 'no-store' });
  const data = await handleJsonResponse<{ events: ArenaEvent[] }>(res);
  return data.events;
}

export async function fetchEventSeats(eventId: string): Promise<EventSeatsResponse> {
  const res = await fetch(`/api/events/${encodeURIComponent(eventId)}/seats`, {
    cache: 'no-store',
  });
  return handleJsonResponse<EventSeatsResponse>(res);
}

export async function fetchBookings(eventId?: string): Promise<BookingRecord[]> {
  const query = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
  const res = await fetch(`/api/bookings${query}`, { cache: 'no-store' });
  const data = await handleJsonResponse<{ bookings: BookingRecord[] }>(res);
  return data.bookings;
}

export async function requestBookingOtp(
  payload: RequestBookingOtpPayload,
): Promise<RequestBookingOtpResponse> {
  const res = await fetch('/api/bookings/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<RequestBookingOtpResponse>(res);
}

export interface VerifyBookingOtpResponse {
  booking: BookingRecord;
  bookedSeatIds?: string[];
  tierSummaries?: TierSummary[];
}

export async function verifyBookingOtp(
  payload: VerifyBookingOtpPayload,
): Promise<VerifyBookingOtpResponse> {
  const res = await fetch('/api/bookings/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<VerifyBookingOtpResponse>(res);
}

export async function deleteBooking(bookingId: string): Promise<{
  cancelledId: string;
  releasedSeatIds: string[];
  eventId: string;
  bookedSeatIds?: string[];
  tierSummaries?: TierSummary[];
}> {
  const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
    method: 'DELETE',
  });
  return handleJsonResponse(res);
}
