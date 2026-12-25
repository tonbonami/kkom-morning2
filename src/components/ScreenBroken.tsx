'use client';

// 화면이 그리다 멈췄을 때 — 전엔 흰 바탕에 영어 한 줄만 떴다. 우댕에게는 고장 알림이 간다.
import { useEffect } from 'react';
import { reportClientError } from '@/lib/clientReport';

export default function ScreenBroken({ error }: { error: Error }) {
  useEffect(() => { reportClientError('crash', error); }, [error]);
  const btn = { minHeight: 44, borderRadius: 999, padding: '0 24px', fontSize: 14, fontWeight: 600, border: 0 } as const;
  return (
    <div role="alert" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center', background: '#fff8fa', color: '#a45172' }}>
      <p style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>화면을 여는 중에 문제가 생겼어요</p>
      <p style={{ fontSize: 14, margin: 0 }}>적어 둔 것은 그대로 있어요.</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => window.location.reload()} style={{ ...btn, background: '#FB7BA8', color: '#fff' }}>다시 열기</button>
        <button onClick={() => window.location.assign('/')} style={{ ...btn, background: '#fde7ef', color: '#a45172' }}>홈으로</button>
      </div>
    </div>
  );
}
