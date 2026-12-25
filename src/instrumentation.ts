// 서버에서 아무도 안 받은 오류(화면 그리기·감싸지 않은 길) → 한 시간에 세 번이면 우댕 폰에(lib/opsStore.server.ts)
export async function onRequestError(err: unknown, request: { path: string }): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.VERCEL_ENV !== 'production') return;
  try {
    const { noteBurst } = await import('./lib/opsStore.server');
    const path = request.path.split('?')[0];
    await noteBurst(`req_${path}`, 3, 3600_000, '고장: 서버 오류', `${path} — ${err instanceof Error ? err.message : String(err)}`);
  } catch { /* 알리다가 또 틀리면 그만 */ }
}
