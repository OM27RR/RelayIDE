import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt, { type SignOptions } from 'jsonwebtoken';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string;
}

export const AUTH_COOKIE_NAME = 'devsync_token';

function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET?.trim() ||
    'devsync-dev-secret-replace-in-production'
  );
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const expiresIn = (process.env.JWT_EXPIRES_IN?.trim() ||
    '7d') as SignOptions['expiresIn'];
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export interface OAuthStatePayload {
  returnOrigin: string;
  keepSignedIn: boolean;
  provider: 'github' | 'google';
  redirectPath?: string;
}

export function signOAuthState(payload: OAuthStatePayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '10m' });
}

export function verifyOAuthState(token: string): OAuthStatePayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<OAuthStatePayload>;
    if (
      decoded.returnOrigin &&
      (decoded.provider === 'github' || decoded.provider === 'google')
    ) {
      return {
        returnOrigin: decoded.returnOrigin,
        keepSignedIn: decoded.keepSignedIn !== false,
        provider: decoded.provider,
        redirectPath:
          typeof decoded.redirectPath === 'string' ? decoded.redirectPath : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<AuthTokenPayload>;
    if (decoded.userId && decoded.email && decoded.name) {
      return {
        userId: decoded.userId,
        email: decoded.email,
        name: decoded.name,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getRequestUser(req: FastifyRequest): AuthTokenPayload | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  return (
    (bearerToken ? verifyAuthToken(bearerToken) : null) ||
    (cookieToken ? verifyAuthToken(cookieToken) : null)
  );
}

export function setAuthCookie(
  reply: FastifyReply,
  token: string,
  persistent = true,
): void {
  const isProd = process.env.NODE_ENV === 'production';
  reply.setCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    path: '/',
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    ...(persistent ? { maxAge: 7 * 24 * 60 * 60 } : {}),
  });
}

export function clearAuthCookie(reply: FastifyReply): void {
  const isProd = process.env.NODE_ENV === 'production';
  reply.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    path: '/',
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
  });
}
