import { describe, it, expect, vi } from 'vitest';

// 파이어베이스 초기화 없이 합치기 함수만 시험한다.
vi.mock('./firebase', () => ({ db: {}, demoReady: Promise.resolve() }));

import { mergeAlbum } from './widgetPhotoAlbum';

const P = (to: string, ms: number) => `widgetPhotos/${to}/${ms}.jpg`;

describe('우리 사진 모아 보기 — 기록 + 위젯 칸 합치기', () => {
  it('같은 파일은 한 장 — 기록에 메모가 비었으면 위젯 칸 메모로 채운다', () => {
    const path = P('우댕', 1764450000000);
    const out = mergeAlbum(
      [{ path, url: 'https://x/a.jpg', caption: '', from: '꼼이', to: '우댕', atMs: 1764450000000 }],
      [{ kind: 'photo', path, url: 'https://x/a.jpg', caption: '퇴근길', from: '꼼이', atMs: 1764450000000, to: '우댕' }],
    );
    expect(out).toEqual([{ key: path, url: 'https://x/a.jpg', caption: '퇴근길', from: '꼼이', atMs: 1764450000000, withChar: true }]);
  });

  it('기록에 없는 위젯 칸 한 장도 들어간다(기록 실패 대비)', () => {
    const out = mergeAlbum([], [{ kind: 'photo', path: P('꼼이', 1764460000000), url: 'u', caption: '', from: '우댕', atMs: 1764460000000, to: '꼼이' }]);
    expect(out).toHaveLength(1);
    expect(out[0].from).toBe('우댕');
  });

  it('위젯 칸이 낙서면 빼고, 최신순', () => {
    const out = mergeAlbum(
      [
        { path: P('꼼이', 1764400000000), url: 'u1', from: '우댕', to: '꼼이', atMs: 1764400000000 },
        { path: P('우댕', 1764460000000), url: 'u2', from: '꼼이', to: '우댕', atMs: 1764460000000 },
      ],
      [{ kind: 'doodle', from: '꼼이', atMs: 1764470000000, to: '우댕' }],
    );
    expect(out.map((p) => p.atMs)).toEqual([1764460000000, 1764400000000]);
  });

  it('보낸 사람이 빠진 옛 기록은 받는 사람으로 정한다', () => {
    expect(mergeAlbum([{ url: 'u', to: '꼼이', atMs: 5 }], [])[0].from).toBe('우댕');
  });

  it('시연 기록 — 파일 없이 주소만 있어도 들어간다', () => {
    const out = mergeAlbum([{ url: '/demo/demo-sea.jpg', caption: '바다', from: '꼼이', to: '우댕', atMs: 1764300000000 }], []);
    expect(out[0]).toMatchObject({ key: 'log-1764300000000_꼼이', url: '/demo/demo-sea.jpg', caption: '바다' });
  });

  it('브이 — 적힌 값을 따르고, 옮긴 옛 기록처럼 모르면 위젯 칸 값, 그것도 없으면 켬', () => {
    const a = P('꼼이', 1764400000000);
    const b = P('우댕', 1764410000000);
    const c = P('꼼이', 1764420000000);
    const out = mergeAlbum(
      [
        { path: a, url: 'ua', from: '우댕', atMs: 1764400000000, withChar: false },
        { path: b, url: 'ub', from: '꼼이', atMs: 1764410000000 },               // 옮긴 옛 기록(값 없음)
        { path: c, url: 'uc', from: '우댕', atMs: 1764420000000 },
      ],
      [{ kind: 'photo', path: b, url: 'ub', from: '꼼이', atMs: 1764410000000, withChar: false }],
    );
    const by = Object.fromEntries(out.map((p) => [p.key, p.withChar]));
    expect(by).toEqual({ [a]: false, [b]: false, [c]: true });
  });

  it('주소·보낸 사람·시각을 모르면 뺀다', () => {
    expect(mergeAlbum([{ url: 'u', atMs: 1 }, { url: 'u', from: '우댕' }, { from: '우댕', atMs: 3 }], [])).toEqual([]);
  });
});
