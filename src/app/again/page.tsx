'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AgainListV1, { type AgainItem } from '@/components/AgainListV1';
import MediaPreviewModal from '@/components/MediaPreviewModal';
import { subscribeAgain, deleteAgain, addAgain, type AgainItemView } from '@/lib/again';
import { fetchOgPreview } from '@/lib/wishlist';
import { moveAgainToWish } from '@/lib/wishMove';
import { nameFromCode } from '@/lib/letters';

export default function AgainPage() {
  const router = useRouter();
  const [me, setMe] = useState<'우댕' | '꼼이' | ''>('');
  const [items, setItems] = useState<AgainItemView[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | undefined>();
  const [previewTitle, setPreviewTitle] = useState<string | undefined>();

  useEffect(() => {
    const userStr = localStorage.getItem('kkom-user');
    if (!userStr) { router.push('/login'); return; }
    setMe(nameFromCode(JSON.parse(userStr).로그인코드) as '우댕' | '꼼이');
    const unsub = subscribeAgain(setItems);
    return () => unsub();
  }, [router]);

  if (!me) return <div className="min-h-app bg-[#F7F9F9] max-w-md mx-auto" />;

  return (
    <>
      <AgainListV1
        me={me}
        items={items as unknown as AgainItem[]}
        onBack={() => router.push('/')}
        onDelete={deleteAgain}
        onAdd={async (draft) => {
          // 직접 추가 = 처음 적는 것 → by === sentBy === me, wishlistCreatedAt 없음
          const preview = draft.url ? (await fetchOgPreview(draft.url)) ?? undefined : undefined;
          await addAgain({
            category: draft.category,
            title: draft.title,
            url: draft.url,
            preview,
            location: draft.location,
            memo: draft.memo,
            by: me,
            sentBy: me,
          });
        }}
        onAddPhoto={() => router.push('/memories')}
        onOpen={(item) => {
          if (!item.url) return;
          setPreviewUrl(item.url);
          setPreviewTitle(item.preview?.title || item.title);
        }}
        onSendBack={async (item) => {
          // 또갈래 → 위시리스트 복귀 — 사진·하트·댓글까지 그대로. 새로 추가한 게 아니라 오늘 센 수에는 안 든다
          try {
            await moveAgainToWish(item.id);
          } catch (e) {
            console.error('위시리스트로 되돌리기 실패:', e);
            alert('되돌리기에 실패했어요. 다시 시도해주세요.');
          }
        }}
      />
      <MediaPreviewModal
        open={!!previewUrl}
        url={previewUrl}
        title={previewTitle}
        onClose={() => setPreviewUrl(undefined)}
      />
    </>
  );
}
