import { NextResponse } from 'next/server';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { consolidateWeeklyGroceries } from '@/lib/weekly/groceries';
import { getEmailRecipients } from '@/lib/weekly/editors';
import { buildSundayCartEmail, sendEmail } from '@/lib/email/mailer';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    let body: { sendEmail?: boolean; weekStart?: string } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      // Allow empty POST body from cron
    }

    const weekStart = body.weekStart || getPlanningWeekStart();
    const plan = await getOrCreateWeeklyPlan(auth.supabase, weekStart);
    const { groceryList, meals } = await consolidateWeeklyGroceries(
      auth.supabase,
      plan.id,
      weekStart
    );

    let emailResult: { sent: boolean; reason?: string } = {
      sent: false,
      reason: 'Email skipped by request',
    };

    if (body.sendEmail !== false && groceryList.items.length > 0) {
      const recipients = await getEmailRecipients(auth.supabase);
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL || 'https://our-kitchen-notebook.vercel.app';

      const email = buildSundayCartEmail({
        weekStart,
        appUrl,
        storeName: groceryList.store_name,
        meals,
        items: groceryList.items,
        skippedCount: groceryList.skipped_pantry_items.length,
        plainText: groceryList.email_text,
      });

      emailResult = await sendEmail({
        to: recipients.sundayCartTo,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });

      if (emailResult.sent) {
        await auth.supabase
          .from('weekly_plans')
          .update({ status: 'staged', staged_at: new Date().toISOString() })
          .eq('id', plan.id);
      }
    }

    return NextResponse.json({
      ok: true,
      weekStart,
      meals,
      groceryList,
      email: emailResult,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to stage groceries' },
      { status: 500 }
    );
  }
}
