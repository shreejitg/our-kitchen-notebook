import nodemailer from 'nodemailer';
import type { GroceryItem, WeeklyPlanItem } from '@/types/recipe';
import { formatReadableWeek } from '@/lib/weekly/week-utils';

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.GMAIL_USER?.trim() &&
      process.env.GMAIL_APP_PASSWORD?.trim() &&
      process.env.GMAIL_APP_PASSWORD !== 'your-16-char-google-app-password'
  );
}

export async function sendEmail(params: {
  to: string | string[];
  cc?: string | string[];
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string; messageId?: string }> {
  if (!isEmailConfigured()) {
    return {
      sent: false,
      reason: 'GMAIL_USER or GMAIL_APP_PASSWORD is not configured in environment variables.',
    };
  }

  const toList = Array.isArray(params.to) ? params.to.filter(Boolean) : [params.to].filter(Boolean);
  if (toList.length === 0) {
    return {
      sent: false,
      reason: 'No email recipient configured in allowed_editors.',
    };
  }

  const ccList = params.cc
    ? Array.isArray(params.cc)
      ? params.cc.filter(Boolean)
      : [params.cc].filter(Boolean)
    : [];

  const user = process.env.GMAIL_USER!.trim();
  const pass = process.env.GMAIL_APP_PASSWORD!.trim().replace(/\s+/g, '');

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from: `"Our Kitchen Notebook" <${user}>`,
    to: toList,
    ...(ccList.length > 0 ? { cc: ccList } : {}),
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { sent: true, messageId: info.messageId };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SLOT_LABELS: Record<string, string> = {
  familiar: 'Familiar Match',
  adjacent: 'Adjacent Twist',
  discovery: 'Nutrition Discovery',
};

export function buildFridayPicksEmail(params: {
  weekStart: string;
  appUrl: string;
  picks: WeeklyPlanItem[];
  tasteSummary: string;
  recipientName?: string;
}): { subject: string; text: string; html: string } {
  const weekLabel = formatReadableWeek(params.weekStart);
  const planUrl = `${params.appUrl.replace(/\/+$/, '')}/plan`;
  const greeting = `Hi ${params.recipientName || 'there'}!`;
  const subject = `This week's 3 recipe picks — Week of ${weekLabel}`;

  const textLines = [
    greeting,
    '',
    `Here are 3 South Indian Instant Pot recipe picks for the week of ${weekLabel} (high protein, high iron, fiber-rich, moderate spice):`,
    '',
    ...params.picks.flatMap((p, idx) => {
      const r = p.recipe;
      if (!r) return [];
      const highlights = (r.nutrition_profile?.highlights || []).join(' · ');
      return [
        `${idx + 1}. [${SLOT_LABELS[p.slot_type] || 'Pick'}] ${r.title}`,
        `   ${r.region}${highlights ? ` · ${highlights}` : ''}`,
        p.appeal_reason ? `   Why it might appeal: ${p.appeal_reason}` : '',
        p.whats_new ? `   What's new: ${p.whats_new}` : '',
        '',
      ].filter(Boolean);
    }),
    `Pick your favorites, add a link of your own, or search new ideas here:`,
    planUrl,
    '',
    `Love, Our Kitchen Notebook`,
  ];

  const cardsHtml = params.picks
    .map((p) => {
      const r = p.recipe;
      if (!r) return '';
      const highlights = (r.nutrition_profile?.highlights || [])
        .map(
          (h) =>
            `<span style="display:inline-block;padding:2px 8px;margin:2px 4px 2px 0;border-radius:999px;background:#f1ece2;color:#4c443c;font-size:11px;">${escapeHtml(h)}</span>`
        )
        .join('');
      return `
        <div style="border:1px solid #e7e0d4;border-radius:16px;padding:18px;margin-bottom:14px;background:#ffffff;">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#b45309;margin-bottom:6px;">
            ${escapeHtml(SLOT_LABELS[p.slot_type] || 'Pick')} · ${escapeHtml(r.region || 'South Indian')}
          </div>
          <div style="font-family:Georgia,serif;font-size:20px;color:#1c1917;margin-bottom:6px;">
            ${escapeHtml(r.title)}
          </div>
          <div style="margin-bottom:8px;">${highlights}</div>
          ${p.appeal_reason ? `<p style="font-size:13px;color:#1c1917;margin:6px 0;"><strong>Why it might appeal:</strong> ${escapeHtml(p.appeal_reason)}</p>` : ''}
          ${p.whats_new ? `<p style="font-size:13px;color:#6b635b;margin:4px 0;"><strong>What's new:</strong> ${escapeHtml(p.whats_new)}</p>` : ''}
        </div>
      `;
    })
    .join('');

  const html = `
    <div style="background:#faf8f4;padding:28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1c1917;">
      <div style="max-width:580px;margin:0 auto;">
        <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:normal;margin:0 0 8px;">${escapeHtml(greeting)}</h1>
        <p style="font-size:14px;color:#6b635b;line-height:1.5;margin:0 0 20px;">
          Here are 3 South Indian Instant Pot recipe picks for the week of <strong>${escapeHtml(weekLabel)}</strong>. Pick your favorites, paste a link you've been craving, or search new ideas — groceries will stage automatically Sunday morning.
        </p>
        ${cardsHtml}
        <div style="text-align:center;margin:24px 0;">
          <a href="${planUrl}" style="display:inline-block;background:#b45309;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 28px;border-radius:999px;">
            Choose This Week's Menu →
          </a>
        </div>
        <p style="font-size:12px;color:#6b635b;text-align:center;margin:16px 0 0;">
          Current taste note: ${escapeHtml(params.tasteSummary)}
        </p>
      </div>
    </div>
  `;

  return { subject, text: textLines.join('\n'), html };
}

export function buildSundayCartEmail(params: {
  weekStart: string;
  appUrl: string;
  storeName: string;
  meals: Array<{ title: string; target_servings: number }>;
  items: GroceryItem[];
  skippedCount: number;
  plainText: string;
}): { subject: string; text: string; html: string } {
  // Exact fixed prefix matched by the user's Sunday 9:00 AM Gemini Instacart Automation
  const subject = `[Our Kitchen Notebook] Sunday Instacart Cart - ${params.weekStart}`;
  const groceriesUrl = `${params.appUrl.replace(/\/+$/, '')}/groceries`;

  const grouped = new Map<string, GroceryItem[]>();
  for (const item of params.items) {
    const cat = item.category || 'Other';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(item);
  }

  const sectionsHtml = Array.from(grouped.entries())
    .map(
      ([cat, catItems]) => `
        <div style="margin-bottom:16px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#b45309;margin-bottom:6px;">
            ${escapeHtml(cat)}
          </div>
          <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6;">
            ${catItems
              .map(
                (i) =>
                  `<li><strong>${escapeHtml(i.qty_display || '')}</strong> ${escapeHtml(i.name)}</li>`
              )
              .join('')}
          </ul>
        </div>
      `
    )
    .join('');

  const html = `
    <div style="background:#faf8f4;padding:28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1c1917;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e7e0d4;border-radius:16px;padding:24px;">
        <h1 style="font-family:Georgia,serif;font-size:24px;font-weight:normal;margin:0 0 6px;">
          Sunday Instacart Cart (${escapeHtml(params.weekStart)})
        </h1>
        <p style="font-size:13px;color:#6b635b;margin:0 0 18px;">
          Store: <strong>${escapeHtml(params.storeName)}</strong> · ${params.meals.length} meal(s) · ${params.skippedCount} in-stock pantry item(s) skipped
        </p>
        <div style="background:#f3efe7;border-radius:10px;padding:12px 14px;margin-bottom:18px;font-size:13px;">
          <strong>Meals this week:</strong>
          ${params.meals.map((m) => `${escapeHtml(m.title)} (${m.target_servings} serv)`).join(' · ')}
        </div>
        ${sectionsHtml}
        <div style="margin-top:20px;text-align:center;">
          <a href="${groceriesUrl}" style="display:inline-block;background:#b45309;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 22px;border-radius:999px;">
            Open Groceries &amp; Mark Ordered →
          </a>
        </div>
      </div>
    </div>
  `;

  return { subject, text: params.plainText, html };
}
