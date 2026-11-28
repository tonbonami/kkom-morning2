'use client';

// 크리스마스 편지 미리 써두기 — 12/10~12/24 동안 두 사람 모두에게 노출.
//   저장한 편지는 12/25 자정 상대 홈(ChristmasHero)에 도착하며 그 전까지는 비공개.
//   ⚠️ 바텀시트는 반드시 body로 portal — [[gotcha-home-overlay-portal]]
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  christmasPrepOpen, christmasYear, daysUntilChristmas,
  subscribeChristmasLetter, saveChristmasLetter, type ChristmasLetter,
} from '@/lib/christmas';

const subj = (n: string) => (n === '우댕' ? '우댕이' : '꼼이');

export default function ChristmasPrep({ me, partner }: { me: string; partner: string }) {
  const prepOpen = christmasPrepOpen();
  const year = christmasYear();
  const dleft = daysUntilChristmas();
  const show = !!me && prepOpen;

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [existing, setExisting] = useState<ChristmasLetter | null>(null);
  useEffect(() => {
    if (!show) return;
    return subscribeChristmasLetter(partner, year, setExisting);
  }, [show, partner, year]);

  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    if (open && existing) setText(existing.text);
  }, [open, existing]);

  useEffect(() => {
    if (!savedFlash) return;
    const timer = setTimeout(() => setSavedFlash(false), 2200);
    return () => clearTimeout(timer);
  }, [savedFlash]);

  if (!show) return null;

  const targetName = subj(partner);

  const save = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    const ok = await saveChristmasLetter(me, partner, year, text);
    setSaving(false);
    if (ok) {
      setOpen(false);
      setSavedFlash(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative flex w-full items-center gap-3 overflow-hidden rounded-[20px] px-4 py-3 text-left transition active:scale-[0.99]"
        style={{
          background: 'linear-gradient(135deg, #FBF6EE, #F4EBDD)',
          border: '1px solid rgba(201, 148, 59, 0.28)',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/emo/xmas/tree.webp"
          alt="크리스마스 트리"
          className="h-11 w-8 shrink-0 object-contain"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[14.5px] font-extrabold" style={{ color: '#3B2D30' }}>
              🎄 {targetName}에게 크리스마스 편지
            </span>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
              style={{ background: '#1A243F', color: '#F7D794' }}
            >
              D-{dleft}
            </span>
          </span>
          <span className="mt-0.5 block text-[12.5px] font-semibold" style={{ color: 'var(--sd-muted)' }}>
            {savedFlash
              ? '편지 저장했어 💗'
              : existing
                ? '편지 준비 완료 ✅ · 다시 쓰기'
                : `${targetName}에게 크리스마스 편지 미리 써두기 · D-${dleft}`}
          </span>
        </span>
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                <motion.div
                  className="fixed inset-0 z-[80] bg-black/40"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                />
                <motion.div
                  className="fixed inset-x-0 bottom-0 z-[81] rounded-t-[26px] bg-[#FFFDF9] px-5 pt-4"
                  style={{ paddingBottom: 'max(1.2rem,env(safe-area-inset-bottom))' }}
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 340, damping: 34 }}
                >
                  <div className="mx-auto mb-3 h-1.5 w-12 rounded-full" style={{ background: 'var(--sd-faint)' }} />
                  <div className="text-[16px] font-extrabold" style={{ color: '#3B2D30' }}>
                    💌 {targetName}에게 크리스마스 편지
                  </div>
                  <div className="mt-1 text-[12.5px] leading-[1.6]" style={{ color: 'var(--sd-muted)' }}>
                    크리스마스 자정에 {targetName} 홈에 도착해. {targetName}는 그 전엔 못 봐 — 비밀이야 🤫
                  </div>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={6}
                    placeholder={`${targetName}에게 하고 싶은 말...`}
                    className="mt-3 w-full resize-none rounded-[16px] border bg-white p-3 text-[15px] leading-[1.75] outline-none focus:border-[#E0568F]"
                    style={{ borderColor: 'rgba(59, 45, 48, 0.12)', color: '#3B2D30' }}
                  />
                  <button
                    type="button"
                    onClick={save}
                    disabled={!text.trim() || saving}
                    className="mt-3 h-12 w-full rounded-[16px] text-[15px] font-bold text-white transition active:scale-[0.98] disabled:opacity-40"
                    style={{ background: 'linear-gradient(180deg, #E86A8D, #C84569)' }}
                  >
                    {saving ? '저장 중...' : existing ? '편지 다시 저장' : '편지 저장하기'}
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
