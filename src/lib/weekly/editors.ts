import type { SupabaseClient } from '@supabase/supabase-js';
import type { AllowedEditor } from '@/types/recipe';

/**
 * Loads household members, roles, and email notification preferences directly
 * from `public.allowed_editors` (single source of truth in Supabase).
 */
export async function listAllowedEditors(
  supabase: SupabaseClient
): Promise<AllowedEditor[]> {
  const { data, error } = await supabase
    .from('allowed_editors')
    .select('email, label, role, receive_friday_picks, receive_friday_cc, receive_sunday_cart, created_at')
    .order('created_at', { ascending: true });

  if (error) {
    // Graceful fallback if migration 003 hasn't been run yet
    const basic = await supabase
      .from('allowed_editors')
      .select('email, label, created_at')
      .order('created_at', { ascending: true });

    return (basic.data ?? []).map((row) => ({
      email: row.email,
      label: row.label ?? null,
      role: 'member' as const,
      receive_friday_picks: false,
      receive_friday_cc: false,
      receive_sunday_cart: false,
      created_at: row.created_at,
    }));
  }

  return (data ?? []).map((row) => ({
    email: row.email,
    label: row.label ?? null,
    role:
      row.role === 'owner' || row.role === 'partner' ? row.role : ('member' as const),
    receive_friday_picks: Boolean(row.receive_friday_picks),
    receive_friday_cc: Boolean(row.receive_friday_cc),
    receive_sunday_cart: Boolean(row.receive_sunday_cart),
    created_at: row.created_at,
  }));
}

export interface EmailRecipients {
  fridayTo: string[];
  fridayCc: string[];
  sundayCartTo: string[];
  partnerEmail: string | null;
  partnerName: string;
}

export async function getEmailRecipients(
  supabase: SupabaseClient
): Promise<EmailRecipients> {
  const editors = await listAllowedEditors(supabase);
  const smtpFallback = process.env.GMAIL_USER?.trim() || null;

  const fridayTo = editors
    .filter((e) => e.receive_friday_picks)
    .map((e) => e.email);
  const fridayCc = editors
    .filter((e) => e.receive_friday_cc && !fridayTo.includes(e.email))
    .map((e) => e.email);
  const sundayCartTo = editors
    .filter((e) => e.receive_sunday_cart)
    .map((e) => e.email);

  const partner =
    editors.find((e) => e.role === 'partner') ||
    editors.find((e) => e.receive_friday_picks) ||
    editors[0] ||
    null;

  return {
    fridayTo: fridayTo.length > 0 ? fridayTo : smtpFallback ? [smtpFallback] : [],
    fridayCc,
    sundayCartTo:
      sundayCartTo.length > 0 ? sundayCartTo : smtpFallback ? [smtpFallback] : [],
    partnerEmail: partner?.email ?? null,
    partnerName: partner?.label?.trim() || 'there',
  };
}
