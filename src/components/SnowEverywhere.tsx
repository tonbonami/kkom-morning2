'use client';
// 눈 오는 날(호평동·서울 중구 중 한 곳이라도)과 크리스마스(12/24·25)엔 앱 모든 화면에 눈 — 우댕 12/10 「모든 화면에 내리게 해줘」.
// 미리보기는 주소 끝에 ?snow=1. 손가락은 그대로 통과한다.

import ChatSnowfall from './ChatSnowfall';
import { useSnowNow } from '@/lib/snowNow';

export default function SnowEverywhere() {
  const snow = useSnowNow(true);
  return snow ? <ChatSnowfall fixed /> : null;
}
