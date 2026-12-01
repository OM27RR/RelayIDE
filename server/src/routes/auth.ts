import type { FastifyInstance } from 'fastify';
import argon2 from 'argon2';
import { z } from 'zod';
import { isDatabaseConnected } from '../db/connect.js';
import { UserModel } from '../models/User.js';
import {
  clearAuthCookie,
  getRequestUser,
  setAuthCookie,
  signAuthToken,
} from '../utils/auth.js';

const AVATAR_COLORS = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#8B5CF6',
];

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Developer';
  return (
    local
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(' ') || 'Developer'
  );
}

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.'),
  name: z.string().trim().min(1).max(40).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/register', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply
        .status(503)
        .send({ error: 'Database is not connected yet. Please try again.' });
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid registration data.',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return reply
        .status(409)
        .send({ error: 'An account with this email already exists.' });
    }

    const name = parsed.data.name || deriveNameFromEmail(email);
    const passwordHash = await argon2.hash(parsed.data.password, {
      type: argon2.argon2id,
    });
    const avatarColor = pickColor(email);

    const user = await UserModel.create({
      name,
      email,
      passwordHash,
      avatarColor,
    });

    const token = signAuthToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
    });
    setAuthCookie(reply, token);

    return reply.status(201).send({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      },
      token,
    });
  });

  app.post('/api/auth/login', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply
        .status(503)
        .send({ error: 'Database is not connected yet. Please try again.' });
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid login credentials.',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const user = await UserModel.findOne({ email });
    if (!user) {
      return reply
        .status(401)
        .send({ error: 'Invalid email or password.' });
    }

    const valid = await argon2.verify(user.passwordHash, parsed.data.password);
    if (!valid) {
      return reply
        .status(401)
        .send({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
    });
    setAuthCookie(reply, token);

    return reply.send({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      },
      token,
    });
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    clearAuthCookie(reply);
    return reply.send({ ok: true });
  });

  app.get('/api/auth/me', async (req, reply) => {
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }

    if (isDatabaseConnected()) {
      const dbUser = await UserModel.findById(authUser.userId)
        .select('name email avatarColor')
        .lean();
      if (dbUser) {
        return reply.send({
          user: {
            id: dbUser._id.toString(),
            name: dbUser.name,
            email: dbUser.email,
            avatarColor: dbUser.avatarColor,
          },
        });
      }
    }

    return reply.send({
      user: {
        id: authUser.userId,
        name: authUser.name,
        email: authUser.email,
        avatarColor: pickColor(authUser.email),
      },
    });
  });
}
