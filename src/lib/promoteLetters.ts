// 예약편지 봉인 해제 + 도착 알림 — 여러 크론이 공유 호출한다.
//
// ⚠️ 배경(왜 이렇게 됐나): 예약편지 전용 크론(notify-pending-letters)은 원래 '5분마다'였는데
//    당시 프로젝트가 Hobby라 sub-daily 크론이 배포를 막아 vercel.json 에서 빠졌고(커밋 b2f6074),
//    대체가 안 들어가 예약편지가 봉인(sealed)된 채 영영 도착 안 하는 사고가 났다(꼼이 생일편지).
//    지금 kkommorning-v2 는 Pro 팀(tonbonamis-projects) 소속이라 sub-daily 크론이 된다 → 2026-09
//    notify-pending-letters(*/5)를 '주 경로'로 되살렸다(정시 도착). 이 승격 로직은 그와 별개로
//    '이미 매일 도는 크론 4개'에도 얹어 백스톱을 둔다(*/5 크론이 또 빠져도 하루 4윈도우로 도착 보장).
//    두 경로가 겹쳐 돌아도 notifiedAt 도장으로 멱등 → 중복 푸시 없음.
//
// ⚠️ 알림 채널: 우댕·꼼이 둘 다 웹푸시 구독이 없고 '네이티브 APNs'만 쓴다. 그래서 편지 알림은
//    APNs 를 우선으로 쏘고(sendApns), 웹푸시는 구독이 있을 때만 병행한다. (예전 편지 라우트는
//    웹푸시만 써서 편지 도착 핑이 폰에 아예 안 떴다.)
//
// ⚠️ 중복 방지: 승격이 끝나면(vault→letters) notifiedAt 을 '무조건' 찍는다. 하루 4번 도는 구조라
//    푸시 결과와 무관하게 도장을 안 찍으면 같은 편지가 최대 4번 재푸시될 수 있다. 편지 본문은
//    승격 시점에 이미 편지함에 떠서(멱등) 알림은 best-effort 로 둔다.
import { db } from './firebase';
import { buildEmoticonNotificationTitle } from './emoticons';
import { isPartnerName, notifyPartner } from './notifyPartner.server';
import { ensureServerFirebaseAuth } from './serverFirebaseAuth';
import {
  collection, query, where, getDocs, doc, getDoc, updateDoc, deleteDoc, runTransaction,
  serverTimestamp, Timestamp,
} from 'firebase/firestore';

export type PromoteResult = { id: string; ok: boolean; channels?: string[]; reason?: string };

// openAt 도래 + 아직 안 보낸 예약편지를 봉인 해제하고 도착 알림을 쏜다. 멱등.
export async function promotePendingLetters(): Promise<{ total: number; sent: number; results: PromoteResult[] }> {
  await ensureServerFirebaseAuth();
  const now = Timestamp.now();
  const snap = await getDocs(query(collection(db, 'letters'), where('openAt', '<=', now)));
  const results: PromoteResult[] = [];

  for (const d of snap.docs) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = d.data() as any;
    if (data.notifiedAt) continue; // 이미 처리됨
    const to = data.to as string | undefined;
    const from = data.from as string | undefined;
    if (!to || !from) {
      await updateDoc(d.ref, { notifiedAt: serverTimestamp() });
      results.push({ id: d.id, ok: false, reason: 'missing to/from' });
      continue;
    }

    // ── 봉인 해제 (letterVault → letters). 멱등: vault 가 이미 없으면 그대로 진행.
    try {
      const vaultRef = doc(db, 'letterVault', d.id);
      const vaultSnap = await getDoc(vaultRef);
      if (vaultSnap.exists()) {
        const v = vaultSnap.data();
        // 편지 3탄 — 배포 전에 예약해 둔 편지도 도착 뒤 첫 개봉은 봉투로(revealVersion 이 vault 에 없으면 붙인다)
        //   도착한 때를 createdAt 으로 — 쓴 날 그대로 두면 그 뒤에 온 편지보다 옛것이 되어 홈·목록 맨 위에 안 떴다(12/25).
        //   쓴 날은 writtenAt 에 남겨 편지지 날짜로 보여 준다.
        await updateDoc(d.ref, {
          ...v, revealVersion: v.revealVersion ?? 1, sealed: false,
          ...(data.writtenAt ? {} : { writtenAt: data.createdAt ?? null, createdAt: data.openAt }),
        });
        await deleteDoc(vaultRef);
      }
    } catch {
      // 승격 실패 → notifiedAt 안 찍고 다음 크론이 재시도
      results.push({ id: d.id, ok: false, reason: 'promote failed' });
      continue;
    }

    // ── 보낼 사람 정하기: 도장(notifiedAt)을 트랜잭션으로 먼저 찍은 쪽만 보낸다.
    //   */5 크론과 매일 크론은 같은 분(아침 07:05·08:00 등)에 함께 돈다. 예전엔 보낸 뒤에 도장을 찍어
    //   8시 정각 같은 예약편지는 두 크론이 다 「아직」으로 보고 알림이 두 번 갈 수 있었다(2026-12-25 점검).
    const claimed = await runTransaction(db, async (tx) => {
      const s = await tx.get(d.ref);
      if (!s.exists() || s.data().notifiedAt) return null;
      tx.update(d.ref, { notifiedAt: serverTimestamp() });
      return s.data();
    }).catch(() => undefined);
    if (claimed === undefined) { results.push({ id: d.id, ok: false, reason: 'claim failed' }); continue; }   // 다음 크론이 다시
    if (claimed === null) continue;                                                                             // 다른 크론이 보냈다

    // ── 알림 문구
    const hasVoice = !!claimed.voice?.data;
    const emoticonIds: string[] = Array.isArray(claimed.emoticonIds)
      ? claimed.emoticonIds.filter((x: unknown) => typeof x === 'string') : [];
    const hasEmoticons = emoticonIds.length > 0;
    const teaser = hasVoice && hasEmoticons ? '예약 보이스 편지와 이모티콘'
      : hasVoice ? '예약 보이스 편지' : '예약 편지';
    const title = hasEmoticons && !hasVoice
      ? buildEmoticonNotificationTitle(from, claimed.body || '', emoticonIds)
      : `${hasVoice ? '🎙' : '💌'} ${from}의 ${teaser}가 도착했어`;

    if (!isPartnerName(to) || !isPartnerName(from)) { results.push({ id: d.id, ok: false, reason: 'unknown name' }); continue; }
    const r = await notifyPartner(to, { title, body: '꼼모닝에서 열어봐 💚', url: '/letters', threadId: 'letters', sender: from });
    results.push({ id: d.id, ok: r.ok, channels: [r.apns && 'apns', r.web && 'web'].filter((x): x is string => !!x) });
  }

  return { total: snap.docs.length, sent: results.filter((r) => r.ok).length, results };
}
