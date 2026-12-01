import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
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

const GITHUB_STATE_COOKIE = 'devsync_github_oauth';

interface GitHubUserResponse {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
}

interface GitHubEmailResponse {
  email: string;
  primary: boolean;
  verified: boolean;
}

function getDefaultClientOrigin(): string {
  const raw = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const first = raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .find(Boolean);
  return first || 'http://localhost:5173';
}

function isAllowedClientOrigin(origin: string): boolean {
  const normalized = origin.replace(/\/+$/, '');
  const raw = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const allowed = raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (allowed.includes('*') || allowed.includes(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.vercel.app')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function resolveClientOrigin(req: FastifyRequest, candidate?: string): string {
  if (candidate && isAllowedClientOrigin(candidate)) {
    return candidate.replace(/\/+$/, '');
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string') {
    try {
      const origin = new URL(referer).origin;
      if (isAllowedClientOrigin(origin)) {
        return origin;
      }
    } catch {
      // Ignore malformed referer
    }
  }
  return getDefaultClientOrigin();
}

function resolveGithubCallbackUrl(req: FastifyRequest): string {
  const configured = process.env.GITHUB_CALLBACK_URL?.trim();
  if (configured) return configured;
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader
      ? protoHeader.split(',')[0].trim()
      : 'http';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host =
    typeof hostHeader === 'string' && hostHeader
      ? hostHeader.split(',')[0].trim()
      : `localhost:${process.env.PORT || 4000}`;
  return `${proto}://${host}/api/auth/github/callback`;
}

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
  keepSignedIn: z.boolean().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
  keepSignedIn: z.boolean().optional(),
});

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(40).optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color.')
    .optional(),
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
    setAuthCookie(reply, token, parsed.data.keepSignedIn ?? true);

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
    if (!user.passwordHash) {
      return reply.status(401).send({
        error: 'This account uses GitHub sign-in. Please continue with GitHub.',
      });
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
    setAuthCookie(reply, token, parsed.data.keepSignedIn ?? true);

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

  app.patch('/api/auth/profile', async (req, reply) => {
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }

    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid profile data.',
      });
    }

    const updates: { name?: string; avatarColor?: string } = {};
    if (parsed.data.name) updates.name = parsed.data.name;
    if (parsed.data.avatarColor) updates.avatarColor = parsed.data.avatarColor;

    const updated = await UserModel.findByIdAndUpdate(
      authUser.userId,
      { $set: updates },
      { new: true },
    )
      .select('name email avatarColor')
      .lean();

    if (!updated) {
      return reply.status(404).send({ error: 'User not found.' });
    }

    const token = signAuthToken({
      userId: updated._id.toString(),
      email: updated.email,
      name: updated.name,
    });
    setAuthCookie(reply, token);

    return reply.send({
      user: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        avatarColor: updated.avatarColor,
      },
      token,
    });
  });

  app.get('/api/auth/github', async (req, reply) => {
    const query = req.query as { origin?: string; keepSignedIn?: string };
    const returnOrigin = resolveClientOrigin(req, query?.origin);
    const keepSignedIn = query?.keepSignedIn !== 'false';
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
      const msg = encodeURIComponent(
        'GitHub OAuth is not configured on the server (missing GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET).',
      );
      return reply.redirect(`${returnOrigin}/login?oauthError=${msg}`);
    }

    const state = crypto.randomBytes(24).toString('hex');
    const callbackUrl = resolveGithubCallbackUrl(req);
    const isProd = process.env.NODE_ENV === 'production';

    reply.setCookie(
      GITHUB_STATE_COOKIE,
      JSON.stringify({ state, returnOrigin, keepSignedIn }),
      {
        httpOnly: true,
        path: '/',
        sameSite: 'lax',
        secure: isProd,
        maxAge: 10 * 60,
      },
    );

    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', callbackUrl);
    authUrl.searchParams.set('scope', 'read:user user:email');
    authUrl.searchParams.set('state', state);

    return reply.redirect(authUrl.toString());
  });

  app.get('/api/auth/github/callback', async (req, reply) => {
    const query = req.query as {
      code?: string;
      state?: string;
      error?: string;
      error_description?: string;
    };

    let storedState: {
      state?: string;
      returnOrigin?: string;
      keepSignedIn?: boolean;
    } = {};
    const rawCookie = req.cookies?.[GITHUB_STATE_COOKIE];
    if (rawCookie) {
      try {
        storedState = JSON.parse(rawCookie) as typeof storedState;
      } catch {
        storedState = {};
      }
    }

    const returnOrigin = resolveClientOrigin(req, storedState.returnOrigin);
    const keepSignedIn = storedState.keepSignedIn ?? true;
    const isProd = process.env.NODE_ENV === 'production';

    reply.clearCookie(GITHUB_STATE_COOKIE, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: isProd,
    });

    const redirectError = (message: string) =>
      reply.redirect(
        `${returnOrigin}/login?oauthError=${encodeURIComponent(message)}`,
      );

    if (query.error) {
      return redirectError(
        query.error_description || 'GitHub authentication was cancelled.',
      );
    }

    if (!query.code || !query.state || query.state !== storedState.state) {
      return redirectError('Invalid or expired GitHub OAuth state. Please try again.');
    }

    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return redirectError('GitHub OAuth is not configured on the server.');
    }

    if (!isDatabaseConnected()) {
      return redirectError('Database is not connected yet. Please try again.');
    }

    try {
      const callbackUrl = resolveGithubCallbackUrl(req);
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code: query.code,
          redirect_uri: callbackUrl,
        }),
      });

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        return redirectError(
          tokenJson.error_description || 'Failed to exchange GitHub authorization code.',
        );
      }

      const ghHeaders = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${tokenJson.access_token}`,
        'User-Agent': 'DevSync-IDE',
      };

      const userRes = await fetch('https://api.github.com/user', {
        headers: ghHeaders,
      });
      if (!userRes.ok) {
        return redirectError('Failed to fetch GitHub user profile.');
      }
      const ghUser = (await userRes.json()) as GitHubUserResponse;

      let resolvedEmail = ghUser.email?.trim().toLowerCase() || '';
      if (!resolvedEmail) {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers: ghHeaders,
        });
        if (emailsRes.ok) {
          const emails = (await emailsRes.json()) as GitHubEmailResponse[];
          const primaryVerified = emails.find((e) => e.primary && e.verified);
          const anyVerified = emails.find((e) => e.verified);
          const chosen = primaryVerified || anyVerified || emails[0];
          if (chosen?.email) {
            resolvedEmail = chosen.email.trim().toLowerCase();
          }
        }
      }

      if (!resolvedEmail) {
        resolvedEmail = `${ghUser.login.toLowerCase()}@users.noreply.github.com`;
      }

      const githubId = String(ghUser.id);
      const displayName = ghUser.name?.trim() || ghUser.login;

      let user = await UserModel.findOne({ githubId });
      if (!user) {
        user = await UserModel.findOne({ email: resolvedEmail });
        if (user) {
          user.githubId = githubId;
          user.githubUsername = ghUser.login;
          if (!user.name) user.name = displayName;
          await user.save();
        } else {
          user = await UserModel.create({
            name: displayName,
            email: resolvedEmail,
            githubId,
            githubUsername: ghUser.login,
            avatarColor: pickColor(resolvedEmail),
          });
        }
      }

      const token = signAuthToken({
        userId: user._id.toString(),
        email: user.email,
        name: user.name,
      });
      setAuthCookie(reply, token, keepSignedIn);

      const hashParams = new URLSearchParams({
        oauthToken: token,
        email: user.email,
        keepSignedIn: keepSignedIn ? '1' : '0',
      });
      return reply.redirect(`${returnOrigin}/login#${hashParams.toString()}`);
    } catch (err) {
      req.log.error(err, 'GitHub OAuth callback failed');
      return redirectError('GitHub authentication failed. Please try again.');
    }
  });
}
