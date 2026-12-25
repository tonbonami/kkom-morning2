import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GIFT_ITEMS } from '../src/lib/gifts';
import { MOOD_OPTIONS } from '../src/lib/moods';

// 워치 앱은 웹 코드를 못 불러와서 같은 표를 따로 들고 있다 — 한쪽만 고치면 여기서 걸린다.
const swift = (f: string) => readFileSync(new URL(`../ios/App/KkomWatch/${f}`, import.meta.url), 'utf8');

describe('워치가 들고 있는 표', () => {
  it('선물 한마디가 웹과 같다', () => {
    const got = Object.fromEntries([...swift('WatchGiftLines.swift').matchAll(/^ {4}"([^"]+)": "([^"]*)",$/gm)].map((m) => [m[1], m[2]]));
    expect(got).toEqual(Object.fromEntries(GIFT_ITEMS.map((g) => [g.id, g.msg])));
  });
  it('기분 이름·이모지·차례가 웹과 같다', () => {
    const body = swift('WatchStore.swift').split('let WATCH_MOODS')[1].split('\n]')[0];
    const got = [...body.matchAll(/\("(\w+)", "([^"]+)", "([^"]+)"\)/g)].map((m) => [m[1], m[2], m[3]]);
    expect(got).toEqual(MOOD_OPTIONS.map((m) => [m.id, m.label, m.emojiFallback]));
  });
});
