// 이모티콘 찾기 회귀 시험 — 피클 2편·재현에서 0건이거나 엉뚱했던 말(2026-11-30). 다시 생기면 여기서 걸린다.
import { describe, it, expect } from 'vitest';
import { makeDoc, searchDocs, searchStrong, type EmoDoc } from './emoSearch';
import { EMO_META } from './emoMeta';
import { ANIM_STICKERS, SAI_STICKERS, KKOM_OFFICE_STICKERS, KKUL_STICKERS, KKUL_ANIM, KKUL_GLASSES_STICKERS, URI_STICKERS, WINTER_STICKERS, DANG_STICKERS, KKOM_STICKERS, DAILY_STICKERS } from './stickerPacks';
import { SAIDAMI_STICKERS } from './miniEmoticons';

const bare = (s: string) => s.split('?')[0];
const lists = [ANIM_STICKERS, SAI_STICKERS, KKOM_OFFICE_STICKERS, SAIDAMI_STICKERS, KKUL_STICKERS, KKUL_ANIM, KKUL_GLASSES_STICKERS, URI_STICKERS, WINTER_STICKERS, DANG_STICKERS, KKOM_STICKERS, DAILY_STICKERS];
const docs: EmoDoc<string>[] = [];
const seen = new Set<string>();
for (const list of lists) for (const s of list) {
  const src = bare(s.image);
  if (seen.has(src)) continue;
  seen.add(src);
  docs.push(makeDoc(src, s.word, EMO_META[src]));
}
const find = (q: string) => searchDocs(docs, q);

describe('검색어 표', () => {
  it('서랍 그림마다 검색어가 있다', () => {
    const missing = docs.filter((d) => !EMO_META[d.item]).map((d) => d.item);
    expect(missing).toEqual([]);
  });
});

describe('이모티콘 찾기(피클 2편 기준선의 실패를 고침)', () => {
  it('자동차·차·드라이브 → 둘이 차 타는 그림', () => {
    expect(find('자동차')[0]).toBe('/emo/uri/26-drive.webp');
    expect(find('드라이브')[0]).toBe('/emo/uri/26-drive.webp');
    expect(find('차')).toContain('/emo/uri/26-drive.webp');
  });
  it('한 글자 「차」에 찰떡·찰칵·참는중이 안 걸린다', () => {
    const r = find('차');
    for (const bad of ['/emo/sai-anim/kkul-tteok-chal.webp', '/emo/uri/05-selfie.webp', '/emo/kkom/office/k09-chameum.webp']) expect(r).not.toContain(bad);
  });
  it('여행 → 여행 가자가 먼저, 드라이브도 나온다', () => {
    const r = find('여행');
    expect(r[0]).toBe('/emo/uri/25-trip.webp');
    expect(r).toContain('/emo/uri/26-drive.webp');
  });
  it('우산 → 둘이 우산 쓴 그림이 창밖 비 장면보다 먼저', () => {
    const r = find('우산');
    expect(r[0]).toBe('/emo/uri/29-umbrella.webp');
  });
  it('두 낱말·문장도 찾는다(전엔 0건)', () => {
    expect(find('우산 챙겨')[0]).toBe('/emo/uri/29-umbrella.webp');
    expect(find('비 오니까 우산 챙겨')[0]).toBe('/emo/uri/29-umbrella.webp');
    expect(find('주말에 차 타고 바람 쐬러 가자')[0]).toBe('/emo/uri/26-drive.webp');
    expect(find('오늘 회사에서 화를 꾹 참았어')[0]).toBe('/emo/kkom/office/k09-chameum.webp');
  });
  it('말 뒤가 바뀐 꼴 — 고마웠어·지쳤어', () => {
    expect(find('고마웠어')).toContain('/emo/winter/w17-thanks.webp');
    const tired = find('지쳤어');
    expect(tired).toContain('/emo/kkom/office/r11-bangjeon.webp');
    expect(tired).toContain('/emo/kkom/office/r10-melting.webp');
  });
  it('우댕 말버릇 「꼼이야 구해줄게」 → 꼼이 안고 달리는 꿀됑이 맨 위', () => {
    expect(find('꼼이야 구해줄게')[0]).toBe('/emo/kkuldaeng/27-guhaejulge.webp');
    expect(find('구해줄게')[0]).toBe('/emo/kkuldaeng/27-guhaejulge.webp');
    // 우댕 12/15 「지켜줄게, 슈퍼꿀댕, 슈퍼로도 검색되게」 — 날아가는 슈퍼꿀됑(28)이 생긴 뒤엔 둘이 맨 위 두 칸(슈퍼꼼이 짝과 같은 규칙)
    expect(find('슈퍼꿀댕').slice(0, 2).sort()).toEqual(['/emo/kkuldaeng/27-guhaejulge.webp', '/emo/kkuldaeng/28-super-errand.webp']);
    expect(find('슈퍼')).toContain('/emo/kkuldaeng/27-guhaejulge.webp');
    expect(find('지켜줄게')).toContain('/emo/kkuldaeng/27-guhaejulge.webp');
  });
  it('슈퍼꼼이 — 슈퍼꼼이·슈퍼꼼슌·슈퍼·구해줄게·지켜줄게로 찾아진다(우댕 12/15)', () => {
    const fly = '/emo/sai/super-fly.webp';
    const rescue = '/emo/sai/super-rescue.webp';
    expect(find('슈퍼꼼이')[0]).toBe(fly);
    expect(find('슈퍼꼼슌')).toEqual(expect.arrayContaining([fly, rescue]));
    for (const w of ['슈퍼', '구해줄게', '지켜줄게']) expect(find(w)).toEqual(expect.arrayContaining([fly, rescue]));
  });
  it('꼼톡 새 이모티콘 9(12/17, 하루 한 장씩) — 제 이름으로 치면 맨 앞(「부끄」는 꼼이 움짤과 같은 이름이라 둘째 안)', () => {
    for (const d of DAILY_STICKERS) expect(find(d.word).slice(0, 2)).toContain(d.image);
    expect(find('꺄')[0]).toBe('/emo/kkuldaeng/31-kya.webp');
    expect(find('내 강아지')[0]).toBe('/emo/uri/44-mydoggy.webp');
    expect(find('똑댕이')[0]).toBe('/emo/uri/45-ttokdaeng.webp');
  });
  it('「꿀랑이」「어흥」「호랑이」 → 호랑이인 척하는 꿀됑이 맨 위', () => {
    for (const w of ['꿀랑이', '어흥', '호랑이', '무섭지']) expect(find(w)[0]).toBe('/emo/kkuldaeng/29-kkulrang.webp');
  });
  it('「슈퍼꿀됑」「출동」 → 혼자 날아가는 슈퍼 꿀됑이 맨 위(구해줄게는 꼼이를 안은 짝)', () => {
    expect(find('슈퍼꿀됑')[0]).toBe('/emo/kkuldaeng/28-super-errand.webp');
    expect(find('출동')[0]).toBe('/emo/kkuldaeng/28-super-errand.webp');
    expect(find('구해줄게')[0]).toBe('/emo/kkuldaeng/27-guhaejulge.webp');
  });
  it('약속 → 손가락 약속 도장만 위에, 파리 쫓는 포차코는 없다', () => {
    const r = find('약속');
    expect(r.slice(0, 2).sort()).toEqual(['/emo/kkuldaeng/21-yaksok.webp', '/emo/sai/yaksok.webp']);
    expect(r).not.toContain('/pochacco_kkom/pochaccofly.png');
  });
  it('피클이 그림만 보고 떠올린 말 — 첫눈·군고구마·열기구', () => {
    expect(find('첫눈')[0]).toBe('/emo/winter/w13-firstsnow.webp');
    expect(find('군고구마')).toContain('/emo/winter/w11-goguma.webp');
    expect(find('열기구')[0]).toBe('/emo/uri/22-fly.webp');
  });
  it('맥주 → 짠, 크리스마스 → 메리크리스마스', () => {
    expect(find('맥주')[0]).toBe('/emo/uri/30-cheers.webp');
    expect(find('크리스마스')[0]).toBe('/emo/winter/w01-merry.webp');
  });
  it('없는 건 없다고(치킨)', () => {
    expect(find('치킨')).toEqual([]);
  });
});

describe('입력칸 단추 추천(확실한 것만)', () => {
  it('옛 목록에 없던 말도 그림에 보이는 말이면 단추에', () => {
    expect(searchStrong(docs, '자동차')[0]).toBe('/emo/uri/26-drive.webp');
    expect(searchStrong(docs, '군고구마')).toContain('/emo/winter/w11-goguma.webp');
  });
  it('짐작한 말·한 글자로는 안 띄운다', () => {
    expect(searchStrong(docs, '차')).toEqual([]);
    expect(searchStrong(docs, '오니까')).toEqual([]);
  });
});
