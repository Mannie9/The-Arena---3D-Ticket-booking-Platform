import mongoose, { Schema, type Document } from 'mongoose';

export interface IBookingOtpDocument extends Document {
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
  expiresAt: Date;
  verifiedAt?: Date;
  createdAt: Date;
}

const BookingOtpSchema = new Schema<IBookingOtpDocument>(
  {
    verificationId: { type: String, required: true, unique: true, index: true },
    eventId: { type: String, required: true, index: true },
    seatIds: { type: [String], required: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    customerPhone: { type: String, trim: true },
    deliveryMethod: {
      type: String,
      enum: ['mobile', 'will_call'],
      default: 'mobile',
    },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'verified', 'expired'],
      default: 'pending',
    },
    expiresAt: { type: Date, required: true, index: true },
    verifiedAt: { type: Date },
  },
  { timestamps: true },
);

export const BookingOtpModel =
  mongoose.models.ArenaBookingOtp ||
  mongoose.model<IBookingOtpDocument>('ArenaBookingOtp', BookingOtpSchema);
