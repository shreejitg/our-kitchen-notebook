import { NextResponse } from 'next/server';
import { requireMutationAuth } from '@/lib/auth/guard';
import { generateWeeklyPicks } from '@/lib/weekly/recommendations';
import { getTasteProfile } from '@/lib/weekly/taste-engine';
import { getEmailRecipients } from '@/lib/weekly/editors';
import { buildFridayPicksEmail, sendEmail } from '@/lib/email/mailer';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    let body: { force?: boolean; sendEmail?: boolean; weekStart?: string } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      // Allow empty POST body from cron
    }

    const weekStart = body.weekStart || getPlanningWeekStart();
    const { plan, items } = await generateWeeklyPicks(auth.supabase, {
      weekStart,
      force: Boolean(body.force),
    });

    let emailResult: { sent: boolean; reason?: string } = {
      sent: false,
      reason: 'Email skipped by request',
    };

    const shouldSendEmail = body.sendEmail !== false;
    const picksToEmail = items.filter(
      (i) => i.selection_status === 'recommended' || i.selection_status === 'selected'
    );

    if (shouldSendEmail && picksToEmail.length > 0) {
      const [profile, recipients] = await Promise.all([
        getTasteProfile(auth.supabase),
        getEmailRecipients(auth.supabase),
      ]);
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL || 'https://our-kitchen-notebook.vercel.app';

      const email = buildFridayPicksEmail({
        weekStart,
        appUrl,
        picks: picksToEmail,
        tasteSummary: profile.learned_summary,
        recipientName: recipients.partnerName,
      });

      emailResult = await sendEmail({
        to: recipients.fridayTo,
        cc: recipients.fridayCc,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });

      if (emailResult.sent) {
        await auth.supabase
          .from('weekly_plans')
          .update({ email_sent_at: new Date().toISOString() })
          .eq('id', plan.id);
      }
    }

    return NextResponse.json({
      ok: true,
      plan,
      items,
      email: emailResult,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate Friday picks' },
      { status: 500 }
    );
  }
}
