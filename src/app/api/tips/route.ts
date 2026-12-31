import { NextResponse } from 'next/server';
import { listKitchenTips } from '@/lib/recipes/service';

export async function GET() {
  try {
    const tips = await listKitchenTips();
    return NextResponse.json({ tips });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load kitchen tips';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
