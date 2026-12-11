import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ArenaEvent,
  BookingRecord,
  RequestBookingOtpResponse,
} from '../../src/types/arena';
import {
  ARENA_EVENTS,
  SEAT_MAP,
  computeTierSummaries,
  getSeedBookedSeatIds,
} from '../../src/utils/arenaLayout';
import { isMongoConnected } from '../config/db';
import { EventModel } from '../models/Event';
import { BookingModel } from '../models/Booking';
import { BookingOtpModel } from '../models/BookingOtp';
import { sendBookingOtpEmail, sendBookingPassEmail } from './emailService';

export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

const OTP_HMAC_SECRET =
  process.env.OTP_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface CreateBookingInput {
  eventId: string;
  seatIds: string[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryMethod?: 'mobile' | 'will_call';
  verificationId?: string;
  verifiedAt?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export class ServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface LocalOtpSession {
  verificationId: string;
  eventId: string;
  seatIds: string[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryMethod: 'mobile' | 'will_call';
  otpHash: string;
  attempts: number;
  status: 'pending' | 'verified' | 'expired';
  expiresAt: string;
  verifiedAt?: string;
  createdAt: string;
}

interface LocalDbSchema {
  events: Record<
    string,
    {
      event: ArenaEvent;
      bookedSeatIds: string[];
    }
  >;
  bookings: BookingRecord[];
  otpSessions?: LocalOtpSession[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DATA_FILE = process.env.ARENA_DB_FILE?.trim()
  ? path.resolve(process.env.ARENA_DB_FILE.trim())
  : path.join(DATA_DIR, 'arena-db.json');
const RESOLVED_DATA_DIR = path.dirname(DATA_FILE);

function ensureLocalDb(): LocalDbSchema {
  if (!fs.existsSync(RESOLVED_DATA_DIR)) {
    fs.mkdirSync(RESOLVED_DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as LocalDbSchema;
      if (parsed && parsed.events && Array.isArray(parsed.bookings)) {
        let changed = false;
        const validIds = new Set(ARENA_EVENTS.map((e) => e.id));
        for (const ev of ARENA_EVENTS) {
          if (!parsed.events[ev.id]) {
            parsed.events[ev.id] = {
              event: ev,
              bookedSeatIds: getSeedBookedSeatIds(ev.id),
            };
            changed = true;
          } else {
            parsed.events[ev.id].event = ev;
          }
        }
        for (const existingId of Object.keys(parsed.events)) {
          if (!validIds.has(existingId)) {
            delete parsed.events[existingId];
            changed = true;
          }
        }
        const filteredBookings = parsed.bookings.filter((b) => validIds.has(b.eventId));
        if (filteredBookings.length !== parsed.bookings.length) {
          parsed.bookings = filteredBookings;
          changed = true;
        }
        if (!Array.isArray(parsed.otpSessions)) {
          parsed.otpSessions = [];
          changed = true;
        }
        if (changed) {
          fs.writeFileSync(DATA_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
        }
        return parsed;
      }
    } catch {
      // Re-seed if corrupted
    }
  }

  const initial: LocalDbSchema = {
    events: {},
    bookings: [],
    otpSessions: [],
  };

  for (const ev of ARENA_EVENTS) {
    initial.events[ev.id] = {
      event: ev,
      bookedSeatIds: getSeedBookedSeatIds(ev.id),
    };
  }

  fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

function saveLocalDb(db: LocalDbSchema): void {
  if (!fs.existsSync(RESOLVED_DATA_DIR)) {
    fs.mkdirSync(RESOLVED_DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function hashOtpCode(verificationId: string, otpCode: string): string {
  return crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`${verificationId}:${otpCode}`)
    .digest('hex');
}

function safeHashEqual(hexA: string, hexB: string): boolean {
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const prefix = local.length <= 2 ? local[0] ?? '*' : local.slice(0, 2);
  return `${prefix}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function isValidEmailAddress(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const email = raw.trim();
  if (!email || email.length > 120 || email.includes('..')) return false;
  const strictEmail =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
  if (!strictEmail.test(email)) return false;
  const tld = email.split('.').pop() || '';
  return /^[a-zA-Z]{2,}$/.test(tld);
}

export function validateBookingInput(input: Partial<CreateBookingInput>): ValidationResult {
  const errors: Record<string, string> = {};

  const eventId = typeof input.eventId === 'string' ? input.eventId.trim() : '';
  if (!eventId) {
    errors.eventId = 'An event selection is required.';
  } else if (!ARENA_EVENTS.some((e) => e.id === eventId)) {
    errors.eventId = 'Selected event does not exist.';
  }

  if (!Array.isArray(input.seatIds) || input.seatIds.length === 0) {
    errors.seatIds = 'Select at least one available seat.';
  } else if (input.seatIds.length > 8) {
    errors.seatIds = 'Maximum 8 seats per booking.';
  } else {
    const cleanIds: string[] = [];
    for (const rawId of input.seatIds) {
      if (typeof rawId !== 'string') {
        errors.seatIds = 'Invalid seat selection format.';
        break;
      }
      cleanIds.push(rawId);
    }
    if (!errors.seatIds) {
      const unique = new Set(cleanIds);
      if (unique.size !== cleanIds.length) {
        errors.seatIds = 'Duplicate seats cannot be booked together.';
      }
      for (const sid of cleanIds) {
        if (!SEAT_MAP.has(sid)) {
          errors.seatIds = `Seat "${sid}" does not exist in this stadium.`;
          break;
        }
      }
    }
  }

  const name = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  if (name.length < 2) {
    errors.customerName = 'Enter your full name (at least 2 characters).';
  } else if (name.length > 80) {
    errors.customerName = 'Name must be 80 characters or fewer.';
  }

  const email = typeof input.customerEmail === 'string' ? input.customerEmail.trim() : '';
  if (!email) {
    errors.customerEmail = 'Email address is required for OTP verification.';
  } else if (!isValidEmailAddress(email)) {
    errors.customerEmail = 'Enter a valid email address (e.g. name@domain.com).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function calculateOrderTotals(seatIds: string[]): {
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
} {
  let subtotal = 0;
  for (const id of seatIds) {
    const seat = SEAT_MAP.get(id);
    if (seat) {
      subtotal += seat.price;
    }
  }
  const serviceFee = Math.round(subtotal * 0.08);
  return {
    subtotal,
    serviceFee,
    totalAmount: subtotal + serviceFee,
  };
}

export async function ensureSeedEventsInMongo(): Promise<void> {
  if (!isMongoConnected()) return;

  const validIds = ARENA_EVENTS.map((e) => e.id);
  await EventModel.deleteMany({ eventId: { $nin: validIds } });

  for (const ev of ARENA_EVENTS) {
    const existing = await EventModel.findOne({ eventId: ev.id }).lean();
    if (!existing) {
      await EventModel.create({
        eventId: ev.id,
        homeTeam: ev.homeTeam,
        awayTeam: ev.awayTeam,
        title: ev.title,
        dateLabel: ev.dateLabel,
        tipoffTime: ev.tipoffTime,
        venue: ev.venue,
        league: ev.league,
        bookedSeatIds: getSeedBookedSeatIds(ev.id),
      });
    }
  }
}

export async function listEvents(): Promise<ArenaEvent[]> {
  if (isMongoConnected()) {
    await ensureSeedEventsInMongo();
    const docs = await EventModel.find().lean();
    const byId = new Map(docs.map((d) => [d.eventId, d]));
    return ARENA_EVENTS.map((ev) => {
      const d = byId.get(ev.id);
      return d
        ? {
            id: d.eventId,
            homeTeam: d.homeTeam,
            awayTeam: d.awayTeam,
            title: d.title,
            dateLabel: d.dateLabel,
            tipoffTime: d.tipoffTime,
            venue: d.venue,
            league: d.league,
          }
        : ev;
    });
  }

  ensureLocalDb();
  return ARENA_EVENTS;
}

export async function getEventSeatsState(eventId: string) {
  const event = ARENA_EVENTS.find((e) => e.id === eventId);
  if (!event) {
    throw new ServiceError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }

  let bookedSeatIds: string[] = [];

  if (isMongoConnected()) {
    await ensureSeedEventsInMongo();
    const doc = await EventModel.findOne({ eventId }).lean();
    if (!doc) {
      throw new ServiceError('Event not found.', 404, 'EVENT_NOT_FOUND');
    }
    const confirmedBookings = await BookingModel.find(
      { eventId, status: 'confirmed' },
      { seatIds: 1 },
    ).lean();
    const confirmedSeatIds = confirmedBookings.flatMap((b) => b.seatIds ?? []);
    const baseSet = new Set<string>(doc.bookedSeatIds ?? []);
    const missingFromEvent = confirmedSeatIds.filter((sid) => !baseSet.has(sid));
    if (missingFromEvent.length > 0) {
      await EventModel.updateOne(
        { eventId },
        { $addToSet: { bookedSeatIds: { $each: missingFromEvent } } },
      );
      missingFromEvent.forEach((sid) => baseSet.add(sid));
    }
    bookedSeatIds = Array.from(baseSet);
  } else {
    const db = ensureLocalDb();
    const evState = db.events[eventId];
    const baseSet = new Set<string>(evState?.bookedSeatIds ?? []);
    const confirmedSeatIds = db.bookings
      .filter((b) => b.eventId === eventId && b.status === 'confirmed')
      .flatMap((b) => b.seatIds ?? []);
    let changed = false;
    for (const sid of confirmedSeatIds) {
      if (!baseSet.has(sid)) {
        baseSet.add(sid);
        changed = true;
      }
    }
    if (changed && evState) {
      evState.bookedSeatIds = Array.from(baseSet);
      saveLocalDb(db);
    }
    bookedSeatIds = Array.from(baseSet);
  }

  const bookedSet = new Set(bookedSeatIds);
  const tierSummaries = computeTierSummaries(bookedSet);

  return {
    event,
    bookedSeatIds,
    tierSummaries,
  };
}

export async function requestBookingOtp(
  input: CreateBookingInput,
  nowMs = Date.now(),
): Promise<RequestBookingOtpResponse> {
  const validation = validateBookingInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid booking details.';
    throw new ServiceError(firstMsg, 400, 'VALIDATION_ERROR');
  }

  const cleanEventId = input.eventId.trim();
  const cleanName = input.customerName.trim();
  const cleanEmail = input.customerEmail.trim().toLowerCase();
  const cleanPhone =
    typeof input.customerPhone === 'string' && input.customerPhone.trim()
      ? input.customerPhone.trim()
      : undefined;
  const cleanDelivery: 'mobile' | 'will_call' =
    input.deliveryMethod === 'will_call' ? 'will_call' : 'mobile';

  const event = ARENA_EVENTS.find((e) => e.id === cleanEventId);
  if (!event) {
    throw new ServiceError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }

  // Ensure selected seats are currently available before sending OTP
  const state = await getEventSeatsState(cleanEventId);
  const bookedSet = new Set(state.bookedSeatIds);
  const conflictSeat = input.seatIds.find((id) => bookedSet.has(id));
  if (conflictSeat) {
    throw new ServiceError(
      `Seat ${conflictSeat} is already booked. Please choose another seat.`,
      409,
      'SEAT_CONFLICT',
    );
  }

  const verificationId = `otp_${crypto.randomBytes(8).toString('hex')}`;
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtpCode(verificationId, otpCode);
  const expiresAt = new Date(nowMs + OTP_EXPIRY_MS);
  const createdAt = new Date(nowMs);

  const seatLabels = input.seatIds.map((id) => {
    const spec = SEAT_MAP.get(id)!;
    return `${spec.sectionName} Row ${spec.row} #${spec.seatNumber}`;
  });

  if (isMongoConnected()) {
    await BookingOtpModel.updateMany(
      {
        eventId: cleanEventId,
        customerEmail: cleanEmail,
        status: 'pending',
      },
      { $set: { status: 'expired' } },
    );

    await BookingOtpModel.create({
      verificationId,
      eventId: cleanEventId,
      seatIds: input.seatIds,
      customerName: cleanName,
      customerEmail: cleanEmail,
      customerPhone: cleanPhone,
      deliveryMethod: cleanDelivery,
      otpHash,
      attempts: 0,
      status: 'pending',
      expiresAt,
    });
  } else {
    const db = ensureLocalDb();
    db.otpSessions = (db.otpSessions ?? []).map((s) =>
      s.eventId === cleanEventId &&
      s.customerEmail === cleanEmail &&
      s.status === 'pending'
        ? { ...s, status: 'expired' as const }
        : s,
    );
    db.otpSessions.unshift({
      verificationId,
      eventId: cleanEventId,
      seatIds: input.seatIds,
      customerName: cleanName,
      customerEmail: cleanEmail,
      customerPhone: cleanPhone,
      deliveryMethod: cleanDelivery,
      otpHash,
      attempts: 0,
      status: 'pending',
      expiresAt: expiresAt.toISOString(),
      createdAt: createdAt.toISOString(),
    });
    // Retain only recent 50 OTP audit entries in local store
    db.otpSessions = db.otpSessions.slice(0, 50);
    saveLocalDb(db);
  }

  let emailRes: { channel: 'brevo' | 'preview'; delivered: boolean };
  try {
    emailRes = await sendBookingOtpEmail({
      to: cleanEmail,
      customerName: cleanName,
      otpCode,
      venue: event.venue,
      eventTitle: event.title,
      seatLabels,
      expiresMinutes: 5,
    });
  } catch (err) {
    if (isMongoConnected()) {
      await BookingOtpModel.updateOne(
        { verificationId },
        { $set: { status: 'expired' } },
      );
    } else {
      const db = ensureLocalDb();
      const rec = db.otpSessions?.find((s) => s.verificationId === verificationId);
      if (rec) {
        rec.status = 'expired';
        saveLocalDb(db);
      }
    }
    throw new ServiceError(
      err instanceof Error
        ? `Could not send verification email: ${err.message}`
        : 'Could not send verification email.',
      502,
      'EMAIL_DELIVERY_FAILED',
    );
  }

  return {
    verificationId,
    maskedEmail: maskEmailAddress(cleanEmail),
    expiresAt: expiresAt.toISOString(),
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    deliveryChannel: emailRes.channel,
    previewOtp: emailRes.channel === 'preview' ? otpCode : undefined,
  };
}

export async function verifyBookingOtpAndCreate(
  payload: { verificationId: string; otpCode: string },
  nowMs = Date.now(),
): Promise<BookingRecord> {
  const verificationId =
    typeof payload.verificationId === 'string' ? payload.verificationId.trim() : '';
  const otpCode = typeof payload.otpCode === 'string' ? payload.otpCode.trim() : '';

  if (!verificationId) {
    throw new ServiceError('Missing verification session. Please book from the start.', 400, 'VALIDATION_ERROR');
  }
  if (!/^\d{6}$/.test(otpCode)) {
    throw new ServiceError('Enter the 6-digit numeric verification OTP.', 400, 'OTP_INVALID');
  }

  if (isMongoConnected()) {
    const session = await BookingOtpModel.findOne({ verificationId });
    if (!session) {
      throw new ServiceError(
        'Verification session not found. Please start your booking again.',
        404,
        'OTP_NOT_FOUND',
      );
    }

    if (session.status !== 'pending') {
      throw new ServiceError(
        'This verification session has expired or was already used. Please book from the start.',
        410,
        'OTP_EXPIRED',
      );
    }

    if (nowMs > session.expiresAt.getTime()) {
      session.status = 'expired';
      await session.save();
      throw new ServiceError(
        '5-minute OTP verification time expired. Please start your seat booking again.',
        410,
        'OTP_EXPIRED',
      );
    }

    const candidateHash = hashOtpCode(verificationId, otpCode);
    if (!safeHashEqual(session.otpHash, candidateHash)) {
      session.attempts += 1;
      if (session.attempts >= OTP_MAX_ATTEMPTS) {
        session.status = 'expired';
        await session.save();
        throw new ServiceError(
          'Maximum OTP attempts reached. Please start your seat booking again.',
          410,
          'OTP_EXPIRED',
        );
      }
      await session.save();
      throw new ServiceError(
        `Incorrect verification OTP. ${OTP_MAX_ATTEMPTS - session.attempts} attempt(s) left.`,
        400,
        'OTP_INVALID',
      );
    }

    const verifiedAt = new Date(nowMs);
    const created = await createBooking({
      eventId: session.eventId,
      seatIds: session.seatIds,
      customerName: session.customerName,
      customerEmail: session.customerEmail,
      customerPhone: session.customerPhone,
      deliveryMethod: session.deliveryMethod,
      verificationId: session.verificationId,
      verifiedAt: verifiedAt.toISOString(),
    });

    session.status = 'verified';
    session.verifiedAt = verifiedAt;
    await session.save();

    return created;
  }

  const db = ensureLocalDb();
  const session = (db.otpSessions ?? []).find(
    (s) => s.verificationId === verificationId,
  );
  if (!session) {
    throw new ServiceError(
      'Verification session not found. Please start your booking again.',
      404,
      'OTP_NOT_FOUND',
    );
  }

  if (session.status !== 'pending') {
    throw new ServiceError(
      'This verification session has expired or was already used. Please book from the start.',
      410,
      'OTP_EXPIRED',
    );
  }

  if (nowMs > new Date(session.expiresAt).getTime()) {
    session.status = 'expired';
    saveLocalDb(db);
    throw new ServiceError(
      '5-minute OTP verification time expired. Please start your seat booking again.',
      410,
      'OTP_EXPIRED',
    );
  }

  const candidateHash = hashOtpCode(verificationId, otpCode);
  if (!safeHashEqual(session.otpHash, candidateHash)) {
    session.attempts += 1;
    if (session.attempts >= OTP_MAX_ATTEMPTS) {
      session.status = 'expired';
      saveLocalDb(db);
      throw new ServiceError(
        'Maximum OTP attempts reached. Please start your seat booking again.',
        410,
        'OTP_EXPIRED',
      );
    }
    saveLocalDb(db);
    throw new ServiceError(
      `Incorrect verification OTP. ${OTP_MAX_ATTEMPTS - session.attempts} attempt(s) left.`,
      400,
      'OTP_INVALID',
    );
  }

  const verifiedAtIso = new Date(nowMs).toISOString();
  const created = await createBooking({
    eventId: session.eventId,
    seatIds: session.seatIds,
    customerName: session.customerName,
    customerEmail: session.customerEmail,
    customerPhone: session.customerPhone,
    deliveryMethod: session.deliveryMethod,
    verificationId: session.verificationId,
    verifiedAt: verifiedAtIso,
  });

  const freshDb = ensureLocalDb();
  const freshSession = (freshDb.otpSessions ?? []).find(
    (s) => s.verificationId === verificationId,
  );
  if (freshSession) {
    freshSession.status = 'verified';
    freshSession.verifiedAt = verifiedAtIso;
    saveLocalDb(freshDb);
  }

  return created;
}

export async function createBooking(input: CreateBookingInput): Promise<BookingRecord> {
  const validation = validateBookingInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid booking payload.';
    throw new ServiceError(firstMsg, 400, 'VALIDATION_ERROR');
  }

  const cleanEventId = input.eventId.trim();
  const cleanName = input.customerName.trim();
  const cleanEmail = input.customerEmail.trim().toLowerCase();
  const cleanPhone =
    typeof input.customerPhone === 'string' && input.customerPhone.trim()
      ? input.customerPhone.trim()
      : undefined;
  const cleanDelivery: 'mobile' | 'will_call' =
    input.deliveryMethod === 'will_call' ? 'will_call' : 'mobile';
  const event = ARENA_EVENTS.find((e) => e.id === cleanEventId);
  if (!event) {
    throw new ServiceError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }

  const totals = calculateOrderTotals(input.seatIds);
  const seatDetails = input.seatIds.map((id) => {
    const spec = SEAT_MAP.get(id)!;
    return {
      seatId: spec.id,
      sectionId: spec.sectionId,
      sectionName: spec.sectionName,
      tier: spec.tier,
      tierLabel: spec.tierLabel,
      row: spec.row,
      seatNumber: spec.seatNumber,
      price: spec.price,
    };
  });

  const bookingId = `bk_${crypto.randomBytes(5).toString('hex')}`;
  const confirmationCode = `IND-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const verifiedAtIso = input.verifiedAt || createdAt;

  const seatNumberLabel = seatDetails
    .map((s) => `${s.sectionName} · Row ${s.row} · #${s.seatNumber}`)
    .join(', ');

  if (isMongoConnected()) {
    await ensureSeedEventsInMongo();

    const duplicateBooking = await BookingModel.exists({
      eventId: cleanEventId,
      status: 'confirmed',
      seatIds: { $in: input.seatIds },
    });
    if (duplicateBooking) {
      throw new ServiceError(
        'One or more selected seats are already booked. Please select different seats.',
        409,
        'SEAT_CONFLICT',
      );
    }

    const updatedEvent = await EventModel.findOneAndUpdate(
      {
        eventId: cleanEventId,
        bookedSeatIds: { $nin: input.seatIds },
      },
      {
        $addToSet: { bookedSeatIds: { $each: input.seatIds } },
      },
      { new: true },
    );

    if (!updatedEvent) {
      throw new ServiceError(
        'One or more selected seats were just booked by another fan. Please select different seats.',
        409,
        'SEAT_CONFLICT',
      );
    }

    try {
      await BookingModel.create({
        bookingId,
        confirmationCode,
        eventId: cleanEventId,
        eventTitle: event.title,
        eventDate: `${event.dateLabel} · ${event.tipoffTime}`,
        seatNumber: seatNumberLabel,
        seatIds: input.seatIds,
        seats: seatDetails,
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone || '',
        deliveryMethod: cleanDelivery,
        emailVerified: true,
        verifiedAt: new Date(verifiedAtIso),
        verificationId: input.verificationId,
        subtotal: totals.subtotal,
        serviceFee: totals.serviceFee,
        totalAmount: totals.totalAmount,
        status: 'confirmed',
        bookingDate: new Date(createdAt),
      });
    } catch (err) {
      await EventModel.updateOne(
        { eventId: cleanEventId },
        { $pull: { bookedSeatIds: { $in: input.seatIds } } },
      ).catch(() => undefined);
      throw err;
    }
  } else {
    const db = ensureLocalDb();
    const evState = db.events[cleanEventId];
    if (!evState) {
      throw new ServiceError('Event not found.', 404, 'EVENT_NOT_FOUND');
    }

    const bookedSet = new Set(evState.bookedSeatIds);
    const conflict = input.seatIds.find((sid) => bookedSet.has(sid));
    if (conflict) {
      throw new ServiceError(
        `Seat ${conflict} is already reserved. Please select another seat.`,
        409,
        'SEAT_CONFLICT',
      );
    }

    evState.bookedSeatIds = Array.from(new Set([...evState.bookedSeatIds, ...input.seatIds]));
    const record: BookingRecord = {
      id: bookingId,
      confirmationCode,
      eventId: cleanEventId,
      eventTitle: event.title,
      eventDate: `${event.dateLabel} · ${event.tipoffTime}`,
      seatIds: input.seatIds,
      seats: seatDetails,
      customerName: cleanName,
      customerEmail: cleanEmail,
      customerPhone: cleanPhone,
      deliveryMethod: cleanDelivery,
      emailVerified: true,
      verifiedAt: verifiedAtIso,
      verificationId: input.verificationId,
      subtotal: totals.subtotal,
      serviceFee: totals.serviceFee,
      totalAmount: totals.totalAmount,
      status: 'confirmed',
      createdAt,
    };
    db.bookings.unshift(record);
    saveLocalDb(db);
    sendBookingPassEmail(record, event).catch((err) => {
      console.warn('[Pass Email Error]', err instanceof Error ? err.message : err);
    });
    return record;
  }

  const confirmedRecord: BookingRecord = {
    id: bookingId,
    confirmationCode,
    eventId: cleanEventId,
    eventTitle: event.title,
    eventDate: `${event.dateLabel} · ${event.tipoffTime}`,
    seatIds: input.seatIds,
    seats: seatDetails,
    customerName: cleanName,
    customerEmail: cleanEmail,
    customerPhone: cleanPhone,
    deliveryMethod: cleanDelivery,
    emailVerified: true,
    verifiedAt: verifiedAtIso,
    verificationId: input.verificationId,
    subtotal: totals.subtotal,
    serviceFee: totals.serviceFee,
    totalAmount: totals.totalAmount,
    status: 'confirmed',
    createdAt,
  };

  sendBookingPassEmail(confirmedRecord, event).catch((err) => {
    console.warn('[Pass Email Error]', err instanceof Error ? err.message : err);
  });

  return confirmedRecord;
}

export async function listBookings(eventId?: string): Promise<BookingRecord[]> {
  if (isMongoConnected()) {
    const query = eventId ? { eventId, status: 'confirmed' } : { status: 'confirmed' };
    const docs = await BookingModel.find(query)
      .sort({ bookingDate: -1, createdAt: -1 })
      .lean();
    return docs.map((d) => ({
      id: d.bookingId,
      confirmationCode: d.confirmationCode,
      eventId: d.eventId,
      eventTitle: d.eventTitle,
      eventDate: d.eventDate,
      seatIds: d.seatIds,
      seats: d.seats,
      customerName: d.customerName,
      customerEmail: d.customerEmail,
      customerPhone: d.customerPhone || undefined,
      deliveryMethod: d.deliveryMethod,
      emailVerified: d.emailVerified ?? true,
      verifiedAt:
        d.verifiedAt instanceof Date ? d.verifiedAt.toISOString() : undefined,
      verificationId: d.verificationId,
      subtotal: d.subtotal,
      serviceFee: d.serviceFee,
      totalAmount: d.totalAmount,
      status: d.status,
      createdAt:
        d.bookingDate instanceof Date
          ? d.bookingDate.toISOString()
          : d.createdAt instanceof Date
            ? d.createdAt.toISOString()
            : String(d.createdAt),
    }));
  }

  const db = ensureLocalDb();
  return db.bookings.filter(
    (b) => b.status === 'confirmed' && (!eventId || b.eventId === eventId),
  );
}

export async function cancelBooking(bookingId: string): Promise<{
  cancelledId: string;
  releasedSeatIds: string[];
  eventId: string;
}> {
  if (isMongoConnected()) {
    const booking = await BookingModel.findOne({ bookingId, status: 'confirmed' });
    if (!booking) {
      throw new ServiceError('Booking not found or already cancelled.', 404, 'BOOKING_NOT_FOUND');
    }

    booking.status = 'cancelled';
    await booking.save();

    await EventModel.updateOne(
      { eventId: booking.eventId },
      { $pull: { bookedSeatIds: { $in: booking.seatIds } } },
    );

    return {
      cancelledId: bookingId,
      releasedSeatIds: booking.seatIds,
      eventId: booking.eventId,
    };
  }

  const db = ensureLocalDb();
  const idx = db.bookings.findIndex((b) => b.id === bookingId && b.status === 'confirmed');
  if (idx === -1) {
    throw new ServiceError('Booking not found or already cancelled.', 404, 'BOOKING_NOT_FOUND');
  }

  const booking = db.bookings[idx];
  booking.status = 'cancelled';
  const releaseSet = new Set(booking.seatIds);
  const evState = db.events[booking.eventId];
  if (evState) {
    evState.bookedSeatIds = evState.bookedSeatIds.filter((sid) => !releaseSet.has(sid));
  }
  saveLocalDb(db);

  return {
    cancelledId: bookingId,
    releasedSeatIds: booking.seatIds,
    eventId: booking.eventId,
  };
}
