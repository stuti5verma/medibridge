import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getSupabaseAdmin, isSupabaseAuthServerConfigured } from '../lib/supabase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string | null;
  email: string;
  role: string;
  fullName: string;
  phone: string;
  avatarUrl: string;
  preferredLanguage: string;
  isDemo: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function resolveExternalAuthUser(params: {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  fallbackDomain: string;
}) {
  const email = params.email.toLowerCase();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, params.uid))
    .limit(1);

  let dbUser = existing[0];
  if (!dbUser && email) {
    const byEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (byEmail[0]) {
      const [updated] = await db
        .update(users)
        .set({ uid: params.uid, updatedAt: new Date() })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      dbUser = updated;
    }
  }

  if (!dbUser) {
    const resolvedEmail = email || `${params.uid}@${params.fallbackDomain}`;
    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: resolvedEmail,
        role: 'patient',
        fullName: params.displayName,
        avatarUrl: params.avatarUrl,
        preferredLanguage: 'en',
        isDemo: false,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: resolvedEmail, updatedAt: new Date() },
      })
      .returning();
    dbUser = created;
  }

  return dbUser;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    // 1. Custom HMAC session token (email/password or demo login)
    if (token.startsWith('gs_')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
        return;
      }
      const rows = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          role: users.role,
          fullName: users.fullName,
          phone: users.phone,
          avatarUrl: users.avatarUrl,
          preferredLanguage: users.preferredLanguage,
          isDemo: users.isDemo,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.id, payload.userId))
        .limit(1);

      const user = rows[0];
      if (!user || !user.isActive) {
        res.status(401).json({ error: 'Account not found or inactive.' });
        return;
      }
      req.authUser = {
        id: user.id,
        uid: user.uid,
        email: user.email,
        role: user.role,
        fullName: user.fullName,
        phone: user.phone || '',
        avatarUrl: user.avatarUrl || '',
        preferredLanguage: user.preferredLanguage,
        isDemo: user.isDemo,
      };
      next();
      return;
    }

    // 2. Supabase Auth JWT (preferred when configured)
    let dbUser;
    if (isSupabaseAuthServerConfigured()) {
      const supabaseAdmin = getSupabaseAdmin();
      if (!supabaseAdmin) {
        res.status(401).json({ error: 'Authentication service is unavailable.' });
        return;
      }
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user) {
        res.status(401).json({ error: 'Invalid or expired Supabase session token.' });
        return;
      }
      const sbUser = data.user;
      const meta = (sbUser.user_metadata || {}) as Record<string, unknown>;
      const email = (sbUser.email || '').toLowerCase();
      const displayName =
        (typeof meta['full_name'] === 'string' && meta['full_name']) ||
        (typeof meta['name'] === 'string' && meta['name']) ||
        email.split('@')[0] ||
        'Care Member';
      const avatarUrl =
        (typeof meta['avatar_url'] === 'string' && meta['avatar_url']) ||
        (typeof meta['picture'] === 'string' && meta['picture']) ||
        '';
      dbUser = await resolveExternalAuthUser({
        uid: sbUser.id,
        email,
        displayName,
        avatarUrl,
        fallbackDomain: 'supabase.local',
      });
    } else {
      // 3. Legacy Firebase Auth ID Token fallback (until Supabase Auth secrets are added)
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email || '').toLowerCase();
      dbUser = await resolveExternalAuthUser({
        uid: decoded.uid,
        email,
        displayName: decoded.name || email.split('@')[0] || 'Care Member',
        avatarUrl: decoded.picture || '',
        fallbackDomain: 'firebase.local',
      });
    }

    if (!dbUser.isActive) {
      res.status(403).json({ error: 'Account is deactivated.' });
      return;
    }

    req.authUser = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      role: dbUser.role,
      fullName: dbUser.fullName,
      phone: dbUser.phone || '',
      avatarUrl: dbUser.avatarUrl || '',
      preferredLanguage: dbUser.preferredLanguage,
      isDemo: dbUser.isDemo,
    };
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Invalid authentication credentials.' });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role) && req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
