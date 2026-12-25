import { NextRequest, NextResponse } from 'next/server';
import { validateWidgetPhotoBody, type WidgetPhotoRequest } from '@/lib/widgetPhotoRequest';
import { notifyWidgetPhoto } from '@/lib/widgetPhotoNotify';
import { withMember } from '@/lib/apiGuard.server';

async function run(req: NextRequest) {
  let body: WidgetPhotoRequest;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }
  if (!validateWidgetPhotoBody(body)) {
    return NextResponse.json({ error: 'from/photo required' }, { status: 400 });
  }
  const pushed = await notifyWidgetPhoto(body.from);
  return NextResponse.json({ ok: true, pushed });
}

export const POST = withMember('widget-photo', run);
