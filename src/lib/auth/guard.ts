import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getEnvAllowedEditorEmails,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface EditorSession {
  configured: boolean;
  authenticated: boolean;
  email: string | null;
  isEditor: boolean;
}

export async function isEmailAllowlisted(
  email: string | null | undefined,
  supabase?: SupabaseClient
): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  const envList = getEnvAllowedEditorEmails();
  if (envList.includes(normalized)) {
    return true;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('allowed_editors')
        .select('email')
        .eq('email', normalized)
        .maybeSingle();
      if (!error && data?.email) {
        return true;
      }
    } catch {
      // Fall through if table isn't initialized yet
    }
  }

  return false;
}

export async function getEditorSession(): Promise<EditorSession> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      email: null,
      isEditor: false,
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email) {
      return {
        configured: true,
        authenticated: false,
        email: null,
        isEditor: false,
      };
    }

    const email = user.email.toLowerCase();
    const isEditor = await isEmailAllowlisted(email, supabase);

    return {
      configured: true,
      authenticated: true,
      email,
      isEditor,
    };
  } catch {
    return {
      configured: true,
      authenticated: false,
      email: null,
      isEditor: false,
    };
  }
}

export function verifyBearerApiKey(request: Request): boolean {
  const configuredKey = process.env.SYNC_API_KEY;
  if (!configuredKey || configuredKey.trim().length < 16) {
    return false;
  }

  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return false;

  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(token, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export type MutationAuthResult =
  | {
      ok: true;
      mode: 'api_key' | 'session';
      actor: string;
      supabase: SupabaseClient;
    }
  | {
      ok: false;
      status: 401 | 403 | 503;
      error: string;
    };

/**
 * Authorizes mutating API requests (POST / PATCH / DELETE / sync) via EITHER:
 *   1. `Authorization: Bearer <SYNC_API_KEY>` (Google Apps Script / future MCP / scripts)
 *   2. An authenticated Supabase Auth session whose email is in the editor allowlist.
 */
export async function requireMutationAuth(request: Request): Promise<MutationAuthResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      status: 503,
      error: 'Supabase is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and keys in .env.local.',
    };
  }

  // Path 1: Bearer API Key (for Sunday Apps Script & automation agents)
  const hasBearer = request.headers.get('authorization')?.startsWith('Bearer ');
  if (hasBearer) {
    if (!verifyBearerApiKey(request)) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid Bearer SYNC_API_KEY.',
      };
    }

    if (!isSupabaseAdminConfigured()) {
      return {
        ok: false,
        status: 503,
        error: 'SUPABASE_SERVICE_ROLE_KEY is required for API-key mutations.',
      };
    }

    return {
      ok: true,
      mode: 'api_key',
      actor: 'automation:sync-api-key',
      supabase: createSupabaseAdminClient(),
    };
  }

  // Path 2: Browser session via Supabase Auth (Google OAuth / Email)
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Sign in with Google or email, or provide a valid Bearer SYNC_API_KEY.',
    };
  }

  const allowed = await isEmailAllowlisted(user.email, supabase);
  if (!allowed) {
    return {
      ok: false,
      status: 403,
      error: `Signed in as ${user.email}, which is not on the allowed editors list.`,
    };
  }

  return {
    ok: true,
    mode: 'session',
    actor: user.email.toLowerCase(),
    supabase,
  };
}
