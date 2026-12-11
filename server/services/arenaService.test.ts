import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { AddressInfo } from 'node:net';
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  ServiceError,
  calculateOrderTotals,
  cancelBooking,
  getEventSeatsState,
  isValidEmailAddress,
  requestBookingOtp,
  validateBookingInput,
  verifyBookingOtpAndCreate,
} from './arenaService';
import { MONGODB_DB_NAME } from '../config/db';
import { BookingModel } from '../models/Booking';
import { apiRouter } from '../routes/api';
import { ARENA_EVENTS } from '../../src/utils/arenaLayout';
import { generateTicketPassPdfBuffer } from './emailService';
import { buildTicketPdfFilename, getTicketGateLabel } from '../../src/utils/ticketPassHelpers';

test('validateBookingInput rejects missing fields and invalid email', () => {
  const res = validateBookingInput({
    eventId: '',
    seatIds: [],
    customerName: 'A',
    customerEmail: 'invalid-email',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.eventId);
  assert.ok(res.errors.seatIds);
  assert.ok(res.errors.customerName);
  assert.ok(res.errors.customerEmail);

  assert.equal(isValidEmailAddress('fan@gmail..com'), false);
  assert.equal(isValidEmailAddress('fan@domain.123'), false);
  assert.equal(isValidEmailAddress('mridulshrm997@gmail.com'), true);
});

test('validateBookingInput rejects unknown seat IDs and duplicates', () => {
  const unknown = validateBookingInput({
    eventId: ARENA_EVENTS[0].id,
    seatIds: ['NON-EXISTENT-SEAT'],
    customerName: 'Alex Morgan',
    customerEmail: 'alex@example.com',
  });
  assert.equal(unknown.valid, false);
  assert.ok(unknown.errors.seatIds);

  const dup = validateBookingInput({
    eventId: ARENA_EVENTS[0].id,
    seatIds: ['S202-B-02', 'S202-B-02'],
    customerName: 'Alex Morgan',
    customerEmail: 'alex@example.com',
  });
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.seatIds);
});

test('validateBookingInput accepts valid booking payload', () => {
  const ok = validateBookingInput({
    eventId: ARENA_EVENTS[0].id,
    seatIds: ['S202-B-02', 'S202-B-03'],
    customerName: 'Alex Morgan',
    customerEmail: 'alex@example.com',
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.errors, {});
});

test('calculateOrderTotals computes subtotal and 8% arena service fee', () => {
  const totals = calculateOrderTotals(['S202-B-02']);
  assert.equal(totals.subtotal, 560);
  assert.equal(totals.serviceFee, Math.round(560 * 0.08));
  assert.equal(totals.totalAmount, totals.subtotal + totals.serviceFee);
});

test('Mongoose BookingModel targets basketball_ticket_booking and validates all required booking fields', () => {
  assert.equal(MONGODB_DB_NAME, 'basketball_ticket_booking');

  const doc = new BookingModel({
    bookingId: 'bk_schema_check',
    confirmationCode: 'IND-123ABC',
    eventId: ARENA_EVENTS[0].id,
    eventTitle: ARENA_EVENTS[0].title,
    eventDate: `${ARENA_EVENTS[0].dateLabel} · ${ARENA_EVENTS[0].tipoffTime}`,
    seatNumber: 'Suite 202 · Row B · #3',
    seatIds: ['S202-B-03'],
    seats: [
      {
        seatId: 'S202-B-03',
        sectionId: 'S202',
        sectionName: 'Suite 202',
        tier: 'club_suites',
        tierLabel: 'Club Suites',
        row: 'B',
        seatNumber: 3,
        price: 560,
      },
    ],
    customerName: 'Mridul Sharma',
    customerEmail: 'mridul@example.com',
    customerPhone: '+91 98200 12345',
    subtotal: 560,
    serviceFee: 45,
    totalAmount: 605,
    status: 'confirmed',
    bookingDate: new Date(),
  });

  const validationError = doc.validateSync();
  assert.equal(validationError, undefined);
  assert.equal(doc.customerName, 'Mridul Sharma');
  assert.equal(doc.customerEmail, 'mridul@example.com');
  assert.equal(doc.customerPhone, '+91 98200 12345');
  assert.equal(doc.seatNumber, 'Suite 202 · Row B · #3');
  assert.equal(doc.bookingId, 'bk_schema_check');
  assert.equal(doc.status, 'confirmed');
  assert.ok(doc.bookingDate instanceof Date);
});

test('OTP verification enforces 5-minute window and locks booking after expiry', async () => {
  const startMs = Date.now();
  const otpSession = await requestBookingOtp(
    {
      eventId: ARENA_EVENTS[0].id,
      seatIds: ['S202-B-02'],
      customerName: 'Test Fan',
      customerEmail: 'testfan@example.in',
      deliveryMethod: 'mobile',
    },
    startMs,
  );
  assert.ok(otpSession.verificationId.startsWith('otp_'));
  assert.equal(otpSession.expiresInSeconds, 300);
  assert.ok(otpSession.previewOtp && /^\d{6}$/.test(otpSession.previewOtp));

  // Expired after 5 minutes + 1ms
  await assert.rejects(
    () =>
      verifyBookingOtpAndCreate(
        {
          verificationId: otpSession.verificationId,
          otpCode: otpSession.previewOtp!,
        },
        startMs + OTP_EXPIRY_MS + 1,
      ),
    (err: unknown) => err instanceof ServiceError && err.code === 'OTP_EXPIRED',
  );
});

test('OTP verification succeeds within 5 minutes, persists seat as booked in DB, and prevents re-booking', async () => {
  const startMs = Date.now();
  const targetSeat = 'S202-B-03';
  const otpSession = await requestBookingOtp(
    {
      eventId: ARENA_EVENTS[0].id,
      seatIds: [targetSeat],
      customerName: 'Verified Fan',
      customerEmail: 'verified@example.in',
      deliveryMethod: 'mobile',
    },
    startMs,
  );

  // Wrong OTP increments attempts
  await assert.rejects(
    () =>
      verifyBookingOtpAndCreate(
        {
          verificationId: otpSession.verificationId,
          otpCode: otpSession.previewOtp === '000000' ? '111111' : '000000',
        },
        startMs + 5000,
      ),
    (err: unknown) =>
      err instanceof ServiceError &&
      err.code === 'OTP_INVALID' &&
      err.message.includes(String(OTP_MAX_ATTEMPTS - 1)),
  );

  // Correct OTP within 5 minutes confirms booking and marks seat unavailable in DB
  const booking = await verifyBookingOtpAndCreate(
    {
      verificationId: otpSession.verificationId,
      otpCode: otpSession.previewOtp!,
    },
    startMs + 10_000,
  );
  assert.equal(booking.emailVerified, true);
  assert.ok(booking.verifiedAt);
  assert.equal(booking.verificationId, otpSession.verificationId);

  const afterBookingState = await getEventSeatsState(ARENA_EVENTS[0].id);
  assert.equal(afterBookingState.bookedSeatIds.includes(targetSeat), true);

  // Attempting to book the same seat again must be rejected with 409 SEAT_CONFLICT
  await assert.rejects(
    () =>
      requestBookingOtp({
        eventId: ARENA_EVENTS[0].id,
        seatIds: [targetSeat],
        customerName: 'Another Fan',
        customerEmail: 'other@example.in',
      }),
    (err: unknown) => err instanceof ServiceError && err.code === 'SEAT_CONFLICT',
  );

  const pdfBuffer = generateTicketPassPdfBuffer(booking, ARENA_EVENTS[0]);
  assert.ok(pdfBuffer.subarray(0, 4).toString('utf8') === '%PDF');
  assert.equal(
    buildTicketPdfFilename(booking.confirmationCode),
    `${booking.confirmationCode}-MatchPass.pdf`,
  );
  assert.equal(getTicketGateLabel('club_suites'), 'CLUB CONCOURSE B');

  await cancelBooking(booking.id);
  const afterCancelState = await getEventSeatsState(ARENA_EVENTS[0].id);
  assert.equal(afterCancelState.bookedSeatIds.includes(targetSeat), false);
});

test('Express booking APIs support book, fetch, duplicate conflict, and delete lifecycle', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api`;

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; dbName: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.dbName, 'basketball_ticket_booking');

    const otpRes = await fetch(`${baseUrl}/bookings/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: ARENA_EVENTS[0].id,
        seatIds: ['102-A-02'],
        customerName: 'API Integration Tester',
        customerEmail: 'api.tester@example.com',
        customerPhone: '+91 98111 22334',
      }),
    });
    assert.equal(otpRes.status, 200);
    const otpJson = (await otpRes.json()) as {
      verificationId: string;
      previewOtp: string;
    };
    assert.ok(otpJson.previewOtp);

    const verifyRes = await fetch(`${baseUrl}/bookings/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationId: otpJson.verificationId,
        otpCode: otpJson.previewOtp,
      }),
    });
    assert.equal(verifyRes.status, 201);
    const verifyJson = (await verifyRes.json()) as {
      booking: { id: string; customerPhone?: string; seatIds: string[] };
      bookedSeatIds: string[];
    };
    assert.equal(verifyJson.booking.customerPhone, '+91 98111 22334');
    assert.equal(verifyJson.bookedSeatIds.includes('102-A-02'), true);

    const listRes = await fetch(`${baseUrl}/bookings`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { bookings: Array<{ id: string }> };
    assert.equal(listJson.bookings.some((b) => b.id === verifyJson.booking.id), true);

    const dupRes = await fetch(`${baseUrl}/bookings/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: ARENA_EVENTS[0].id,
        seatIds: ['102-A-02'],
        customerName: 'Duplicate Fan',
        customerEmail: 'dup@example.com',
      }),
    });
    assert.equal(dupRes.status, 409);

    const delRes = await fetch(`${baseUrl}/bookings/${verifyJson.booking.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delJson = (await delRes.json()) as { bookedSeatIds: string[] };
    assert.equal(delJson.bookedSeatIds.includes('102-A-02'), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
