import { Router, type Request, type Response, type NextFunction } from 'express';
import { getDatabaseStatus } from '../config/db';
import { isEmailConfigured } from '../services/emailService';
import {
  ServiceError,
  cancelBooking,
  getEventSeatsState,
  listBookings,
  listEvents,
  requestBookingOtp,
  validateBookingInput,
  verifyBookingOtpAndCreate,
} from '../services/arenaService';

export const apiRouter = Router();

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const dbStatus = getDatabaseStatus();
  res.json({
    ok: true,
    database: dbStatus.mode,
    dbName: dbStatus.dbName,
    mongoConfigured: dbStatus.configured,
    ...(dbStatus.lastError ? { mongoError: dbStatus.lastError } : {}),
    emailTransport: isEmailConfigured() ? 'brevo' : 'preview-fallback',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/events', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const events = await listEvents();
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

apiRouter.get(
  '/events/:eventId/seats',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const eventId = String(req.params.eventId || '');
      const state = await getEventSeatsState(eventId);
      res.json(state);
    } catch (err) {
      next(err);
    }
  },
);

apiRouter.get('/bookings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const eventId =
      typeof req.query.eventId === 'string' && req.query.eventId.trim()
        ? req.query.eventId.trim()
        : undefined;
    const bookings = await listBookings(eventId);
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

apiRouter.post(
  '/bookings/request-otp',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body ?? {};
      const validation = validateBookingInput(body);
      if (!validation.valid) {
        res.status(400).json({
          error: Object.values(validation.errors)[0] || 'Validation failed.',
          code: 'VALIDATION_ERROR',
          fields: validation.errors,
        });
        return;
      }

      const otpSession = await requestBookingOtp({
        eventId: body.eventId,
        seatIds: body.seatIds,
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        customerPhone: body.customerPhone,
        deliveryMethod: body.deliveryMethod,
      });

      res.status(200).json(otpSession);
    } catch (err) {
      next(err);
    }
  },
);

apiRouter.post(
  '/bookings/verify-otp',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body ?? {};
      const booking = await verifyBookingOtpAndCreate({
        verificationId: body.verificationId,
        otpCode: body.otpCode,
      });
      const state = await getEventSeatsState(booking.eventId);

      res.status(201).json({
        booking,
        bookedSeatIds: state.bookedSeatIds,
        tierSummaries: state.tierSummaries,
      });
    } catch (err) {
      next(err);
    }
  },
);

apiRouter.post('/bookings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body ?? {};
    const booking = await verifyBookingOtpAndCreate({
      verificationId: body.verificationId,
      otpCode: body.otpCode,
    });
    const state = await getEventSeatsState(booking.eventId);
    res.status(201).json({
      booking,
      bookedSeatIds: state.bookedSeatIds,
      tierSummaries: state.tierSummaries,
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.delete(
  '/bookings/:bookingId',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bookingId = String(req.params.bookingId || '');
      const result = await cancelBooking(bookingId);
      const state = await getEventSeatsState(result.eventId);
      res.json({
        ...result,
        bookedSeatIds: state.bookedSeatIds,
        tierSummaries: state.tierSummaries,
      });
    } catch (err) {
      next(err);
    }
  },
);

apiRouter.use(
  (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }
    console.error('[API Error]', err);
    res.status(500).json({
      error: 'Internal server error. Please try again.',
      code: 'INTERNAL_ERROR',
    });
  },
);
