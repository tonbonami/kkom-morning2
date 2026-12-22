// 코레일 소식(파업·운행 중지·경춘선 지연) 가져오기 — /api/notify-commute 가 30분마다 부른다.
//  · 우댕 12/22 「연착이나, 파업뉴스 같은것은 알림으로 떴으면」.
//  · 실시간 「지연 공지」 공개 데이터는 없다(피클 조사 12/22, 받은함 꼼모닝-출퇴근 6-2). 그래서 코레일이 직접 올리는
//    보도자료(info.korail.com, 운행 중지·재개도 여기 올라온다)와 코레일톡 공지(smart.letskorail.com) 제목만 본다.
//  · 고를지 말지는 lib/commuteLine.ts isCommuteNews(파업은 노선 상관없이, 그 밖엔 경춘선·ITX-청춘이 제목에 있을 때만).
export interface KorailNews { id: string; title: string; date: string; url: string }

const PRESS = 'https://info.korail.com/info/selectBbsNttList.do?bbsNo=199&key=911';
const NOTICE = 'https://smart.letskorail.com/ebizmk/notice/list_plus.do?view=more&offSet=1&bbrdId=000000000032';
const UA = { 'User-Agent': 'Mozilla/5.0 (KkomMorning commute notice check)' };

const text = (h: string) =>
  h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').replace(/새글\s*$/, '').trim();
const ymd = (s: string) => s.replace(/\s+/g, '').replace(/\./g, '-').replace(/-$/, '');

async function get(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`http ${r.status}`);
  return r.text();
}

async function press(): Promise<KorailNews[]> {
  const h = await get(PRESS);
  const out: KorailNews[] = [];
  for (const tr of h.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const n = tr.match(/nttNo=(\d+)/);
    const d = tr.match(/(20\d\d[.-]\d\d[.-]\d\d)/);
    const a = tr.replace(/<!--[\s\S]*?-->/g, '').match(/<a [^>]*nttNo=\d+[^>]*>([\s\S]*?)<\/a>/);
    if (!n || !d || !a) continue;
    out.push({
      id: `press-${n[1]}`,
      title: text(a[1]).slice(0, 120),
      date: ymd(d[1]),
      url: `https://info.korail.com/info/selectBbsNttView.do?bbsNo=199&key=911&nttNo=${n[1]}`,
    });
  }
  return out;
}

async function notice(): Promise<KorailNews[]> {
  const h = await get(NOTICE);
  const out: KorailNews[] = [];
  for (const li of h.match(/<li[\s\S]*?<\/li>/g) ?? []) {
    const n = li.match(/viewDetail\('(\d+)',\s*'(\d+)'\)/);
    const t = li.match(/<strong>([\s\S]*?)<\/strong>/);
    const d = li.match(/class="date">([^<]+)</);
    if (!n || !t || !d) continue;
    out.push({
      id: `notice-${n[2]}`,
      title: text(t[1]).slice(0, 120),
      date: ymd(d[1]),
      url: `https://smart.letskorail.com/ebizmk/notice/detail.do?bbrdId=${n[1]}&ptwtSqno=${n[2]}`,
    });
  }
  return out;
}

/** 두 곳 다 읽어 합친다. 한쪽이 실패해도 나머지는 돌려준다. */
export async function fetchKorailNews(): Promise<{ items: KorailNews[]; errors: string[] }> {
  const res = await Promise.allSettled([press(), notice()]);
  const items: KorailNews[] = [];
  const errors: string[] = [];
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${i === 0 ? 'press' : 'notice'}: ${r.reason instanceof Error ? r.reason.message : 'error'}`);
  });
  return { items, errors };
}
