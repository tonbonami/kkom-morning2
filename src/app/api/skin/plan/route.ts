// 꿀닥터 새 단장 고르기 — GET(읽기: 꼼이·우댕) / PUT(쓰기: 꼼이만). 값은 skinPlan.sanitizePlan 으로 정리해서 통째로 저장.
import { NextRequest, NextResponse } from 'next/server';
import { requireReader, requireWriter } from '@/lib/skinAuth';
import { adminDb } from '@/lib/firebaseAdmin';
import { SKIN_PLAN_PATH } from '@/lib/skinTypes';
import { emptyPlan, sanitizePlan } from '@/lib/skinPlan';

export const dynamic = 'force-dynamic';

export async function GET() {
  const who = await requireReader();
  if (who instanceof NextResponse) return who;
  const d = (await adminDb()!.doc(SKIN_PLAN_PATH).get()).data();
  const plan = d ? { ...sanitizePlan(d), updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined } : emptyPlan();
  return NextResponse.json({ plan, role: who });
}

export async function PUT(req: NextRequest) {
  const who = await requireWriter();
  if (who instanceof NextResponse) return who;
  const body = await req.json().catch(() => ({}));
  const plan = { ...sanitizePlan(body?.plan), updatedAt: new Date().toISOString() };
  await adminDb()!.doc(SKIN_PLAN_PATH).set(plan);
  return NextResponse.json({ ok: true, updatedAt: plan.updatedAt });
}
