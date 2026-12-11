import mongoose, { Schema, type Document } from 'mongoose';

export interface IEventDocument extends Document {
  eventId: string;
  homeTeam: string;
  awayTeam: string;
  title: string;
  dateLabel: string;
  tipoffTime: string;
  venue: string;
  league: string;
  bookedSeatIds: string[];
  updatedAt: Date;
}

const EventSchema = new Schema<IEventDocument>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    homeTeam: { type: String, required: true },
    awayTeam: { type: String, required: true },
    title: { type: String, required: true },
    dateLabel: { type: String, required: true },
    tipoffTime: { type: String, required: true },
    venue: { type: String, required: true },
    league: { type: String, required: true },
    bookedSeatIds: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const EventModel =
  mongoose.models.ArenaEvent ||
  mongoose.model<IEventDocument>('ArenaEvent', EventSchema);
