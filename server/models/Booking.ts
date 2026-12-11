import mongoose, { Schema, type Document } from 'mongoose';
import type { SeatTier } from '../../src/types/arena';

export interface IBookingSeatItem {
  seatId: string;
  sectionId: string;
  sectionName: string;
  tier: SeatTier;
  tierLabel: string;
  row: string;
  seatNumber: number;
  price: number;
}

export interface IBookingDocument extends Document {
  bookingId: string;
  confirmationCode: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  seatNumber: string;
  seatIds: string[];
  seats: IBookingSeatItem[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryMethod?: 'mobile' | 'will_call';
  emailVerified: boolean;
  verifiedAt?: Date;
  verificationId?: string;
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
  status: 'confirmed' | 'cancelled';
  bookingDate: Date;
  createdAt: Date;
}

const BookingSeatItemSchema = new Schema<IBookingSeatItem>(
  {
    seatId: { type: String, required: true },
    sectionId: { type: String, required: true },
    sectionName: { type: String, required: true },
    tier: {
      type: String,
      enum: ['courtside', 'lower_bowl', 'club_suites', 'upper_level'],
      required: true,
    },
    tierLabel: { type: String, required: true },
    row: { type: String, required: true },
    seatNumber: { type: Number, required: true },
    price: { type: Number, required: true },
  },
  { _id: false },
);

const BookingSchema = new Schema<IBookingDocument>(
  {
    bookingId: { type: String, required: true, unique: true, index: true },
    confirmationCode: { type: String, required: true, unique: true },
    eventId: { type: String, required: true, index: true },
    eventTitle: { type: String, required: true },
    eventDate: { type: String, required: true },
    seatNumber: { type: String, required: true },
    seatIds: { type: [String], required: true },
    seats: { type: [BookingSeatItemSchema], required: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    customerPhone: { type: String, trim: true, default: '' },
    deliveryMethod: {
      type: String,
      enum: ['mobile', 'will_call'],
      default: 'mobile',
    },
    emailVerified: { type: Boolean, default: true },
    verifiedAt: { type: Date },
    verificationId: { type: String },
    subtotal: { type: Number, required: true, min: 0 },
    serviceFee: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed',
    },
    bookingDate: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

BookingSchema.index({ eventId: 1, status: 1 });

export const BookingModel =
  mongoose.models.ArenaBooking ||
  mongoose.model<IBookingDocument>('ArenaBooking', BookingSchema);
