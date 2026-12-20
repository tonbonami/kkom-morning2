'use client';
// 꼼트리스 — /kkomtris?m=solo|relay|daily. 화면은 components/kkomtris/KkomtrisGame(브라우저에서만 — 로그인 이름·캔버스).
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Mode } from '@/components/kkomtris/KkomtrisGame';

const KkomtrisGame = dynamic(() => import('@/components/kkomtris/KkomtrisGame'), { ssr: false });

export default function KkomtrisPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('m');
    setMode(m === 'relay' || m === 'daily' ? m : 'solo');
  }, []);
  if (!mode) return <div className="min-h-[100dvh]" style={{ background: '#fdf2f5' }} />;
  return <KkomtrisGame initialMode={mode} onBack={() => router.push('/')} />;
}
