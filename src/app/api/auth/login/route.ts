import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { checkLoginCode } from '@/lib/loginCodes.server';

export const dynamic = 'force-dynamic';

function clientIp(req: NextRequest): string {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim();
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code : '';
  if (!/^\d{4}$/.test(code)) return NextResponse.json({ error: 'bad_code' }, { status: 400 });

  const result = await checkLoginCode(code, clientIp(req));
  if (result === 'locked') {
    return NextResponse.json({ error: 'locked' }, { status: 429, headers: { 'Retry-After': '900' } });
  }
  if (result === 'bad') return NextResponse.json({ error: 'bad_code' }, { status: 401 });
  const auth = adminAuth();
  if (result === 'unconfigured' || !auth) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 });
  }

  const token = await auth.createCustomToken(result.uid, { name: result.name });
  return NextResponse.json({ token, uid: result.uid, name: result.name });
}
