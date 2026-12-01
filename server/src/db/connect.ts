import dns from 'node:dns';
import mongoose from 'mongoose';

let isConnected = false;

/** Connect to MongoDB Atlas using MONGODB_URI or MONGO_URL. */
export async function connectDatabase(): Promise<boolean> {
  const uri = (process.env.MONGODB_URI || process.env.MONGO_URL || '').trim();
  if (!uri) {
    console.warn('[db] MONGODB_URI / MONGO_URL not set; running without MongoDB persistence.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return true;
  }

  const options = {
    dbName: 'devsync',
    serverSelectionTimeoutMS: 10000,
  };

  try {
    await mongoose.connect(uri, options);
    isConnected = true;
    console.log('[db] Connected to MongoDB Atlas (database: devsync)');
    return true;
  } catch (err) {
    const code = (err as { code?: string; syscall?: string } | null)?.code;
    const syscall = (err as { syscall?: string } | null)?.syscall;
    if (
      uri.startsWith('mongodb+srv://') &&
      (syscall === 'querySrv' || code === 'ECONNREFUSED' || code === 'ETIMEOUT')
    ) {
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await mongoose.connect(uri, options);
        isConnected = true;
        console.log('[db] Connected to MongoDB Atlas (database: devsync, public DNS fallback)');
        return true;
      } catch (retryErr) {
        isConnected = false;
        console.error('[db] Failed to connect to MongoDB after DNS fallback:', retryErr);
        return false;
      }
    }

    isConnected = false;
    console.error('[db] Failed to connect to MongoDB:', err);
    return false;
  }
}

export function isDatabaseConnected(): boolean {
  return isConnected && mongoose.connection.readyState === 1;
}
