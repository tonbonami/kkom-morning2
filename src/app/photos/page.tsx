'use client';
// 「우리 사진」 모아 보기 — 홈 화면 위젯으로 서로 보낸 사진 전부(우댕 2026-11-30 「날아가는 거 아냐? 모아서 볼 수 있게」).
// 겉모습은 WidgetPhotoAlbum(안티그래비티 시안, 값 그대로), 여기선 불러오기·크게 보기·새로 보내기만.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { usePose, TOAST_CLASS } from '@/lib/usePose';
import { useRouter } from 'next/navigation';
import WidgetPhotoAlbum, { type AlbumPhoto } from '@/components/WidgetPhotoAlbum';
import PhotoGalleryModal from '@/components/PhotoGalleryModal';
import { WidgetSendSheet } from '@/components/WidgetSendSheet';
import { loadWidgetAlbum } from '@/lib/widgetPhotoAlbum';
import { sendWidgetPhoto } from '@/lib/widgetPhoto';
import { nameFromCode } from '@/lib/letters';
import { isDemo } from '@/lib/demo';

type Person = '우댕' | '꼼이';

// 시안은 --sd-bg(화면 바탕)·--sd-faint(옅은 칸)를 쓴다. 꼼모닝엔 --sd-bg 가 없고 --sd-faint 는 중간 밝기 글자색이라
//   이 화면 안에서만 바탕 #FCFAF7(설정 화면과 같음)·옅은 면 --sd-surface-2 로 맞춘다(보내기 시트는 밖에 둬서 그대로).
const ALBUM_TOKENS = { '--sd-bg': '#FCFAF7', '--sd-faint': 'var(--sd-surface-2)' } as CSSProperties;

// 보낸 사람 브이(위젯·보내기 화면과 같은 그림)
const CHAR_V: Record<Person, string> = { 우댕: '/emo/vpose/kkul-v.webp', 꼼이: '/emo/vpose/kkom-v.webp' };

const SEOUL_DAY =new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' });

export default function PhotosPage() {
  const router = useRouter();
  const [me, setMe] = useState<Person | ''>('');
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ keys: string[]; index: number } | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const reloadQuiet = useCallback(() => { void loadRef.current(true); }, []);
  const pose = usePose(sendOpen, reloadQuiet); // 포즈 그림 — 다 그리면 모아 보기 맨 앞에

  useEffect(() => {
    const raw = localStorage.getItem('kkom-user');
    if (!raw) { router.push('/login'); return; }
    try {
      const name = nameFromCode(JSON.parse(raw).로그인코드);
      if (name === '우댕' || name === '꼼이') setMe(name);
    } catch { router.push('/login'); }
  }, [router]);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try { setPhotos(await loadWidgetAlbum()); }
    catch (e) { setError(e instanceof Error ? e.message : '사진을 불러오지 못했어'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const loadRef = useRef(load);
  loadRef.current = load;

  const byKey = useMemo(() => new Map(photos.map((p) => [p.key, p])), [photos]);
  const shown = viewer ? viewer.keys.map((k) => byKey.get(k)).filter((p): p is AlbumPhoto => !!p) : [];

  const openDoodle = async () => {
    setSendOpen(false);
    if (isDemo()) { router.push('/canvas'); return; }
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      try {
        await (registerPlugin('Canvas') as { open(o: { me: string }): Promise<void> })
          .open({ me: me === '우댕' ? 'udaeng' : 'kkomi' });
        return;
      } catch { /* 아래로 */ }
    }
    router.push('/canvas');
  };

  return (
    <>
      <div style={ALBUM_TOKENS}>
        <WidgetPhotoAlbum
          me={me}
          photos={photos}
          loading={loading}
          error={error}
          onBack={() => (window.history.length > 1 ? router.back() : router.push('/'))}
          onOpen={(key, keys) => setViewer({ keys, index: Math.max(0, keys.indexOf(key)) })}
          onSendNew={() => setSendOpen(true)}
          onRetry={() => { void load(); }}
        />
      </div>

      <PhotoGalleryModal
        open={!!viewer && shown.length > 0}
        photos={shown.map((p) => p.url)}
        captions={shown.map((p) => [`${p.from} · ${SEOUL_DAY.format(new Date(p.atMs))}`, p.caption].filter(Boolean).join(' — '))}
        overlays={shown.map((p) => (p.withChar === false ? null : CHAR_V[p.from]))}
        onSave={async (url) => { await pose.onSaveImage(url).catch((e) => window.alert(e instanceof Error ? e.message : '저장하지 못했어요')); }}
        startIndex={viewer?.index ?? 0}
        onClose={() => setViewer(null)}
      />

      <WidgetSendSheet
        open={sendOpen}
        partner={me === '우댕' ? '꼼이' : '우댕'}
        from={me}
        onClose={() => setSendOpen(false)}
        onSend={async (file, caption, withChar) => {
          if (me !== '우댕' && me !== '꼼이') throw new Error('로그인을 다시 확인해 줘.');
          await sendWidgetPhoto(me, file, caption, withChar);
          void load(true); // 보내자마자 모아 보기 맨 앞에
        }}
        onOpenDoodle={() => { void openDoodle(); }}
        poseAvailable={pose.poseAvailable}
        poseLeft={pose.poseLeft}
        onSendPose={pose.onSendPose}
        onSaveImage={pose.onSaveImage}
      />
      {pose.toast && <div className={TOAST_CLASS} style={{ bottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>{pose.toast}</div>}
    </>
  );
}
