import mongoose from 'mongoose';

const rawDbName = process.env.MONGODB_DB_NAME?.trim() || '';
export const MONGODB_DB_NAME = /^[a-zA-Z0-9_-]{1,64}$/.test(rawDbName)
  ? rawDbName
  : 'basketball_ticket_booking';

let mongoConnected = false;
let lastMongoError: string | null = null;

function sanitizeMongoError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, 'mongodb://***');
}

export async function connectDatabase(): Promise<boolean> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.log(
      `[DB] MONGODB_URI not configured; using local persistent store (target DB when configured: ${MONGODB_DB_NAME}).`,
    );
    mongoConnected = false;
    lastMongoError = null;
    return false;
  }

  try {
    await mongoose.connect(uri, {
      dbName: MONGODB_DB_NAME,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });
    mongoConnected = true;
    lastMongoError = null;
    console.log(
      `[DB] Connected to MongoDB database "${mongoose.connection.name || MONGODB_DB_NAME}" via Mongoose.`,
    );
    return true;
  } catch (err) {
    const safeMsg = sanitizeMongoError(err);
    console.warn(
      '[DB] MongoDB unreachable, falling back to local persistent store:',
      safeMsg,
    );
    mongoConnected = false;
    lastMongoError = safeMsg;
    return false;
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export function getDatabaseStatus(): {
  connected: boolean;
  mode: 'mongodb' | 'local-persistent-store';
  dbName: string;
  configured: boolean;
  lastError: string | null;
} {
  const connected = isMongoConnected();
  return {
    connected,
    mode: connected ? 'mongodb' : 'local-persistent-store',
    dbName: connected
      ? mongoose.connection.name || MONGODB_DB_NAME
      : MONGODB_DB_NAME,
    configured: Boolean(process.env.MONGODB_URI?.trim()),
    lastError: connected ? null : lastMongoError,
  };
}
