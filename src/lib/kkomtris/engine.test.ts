import { describe, expect, it } from 'vitest';
import {
  COLS, ROWS, newGrid, settle, removeRows, heartSpot, meltTarget, cloudSpot, encodeGrid, decodeGrid,
  dailySeq, botPlay, breathe, rng32, rot, fits, dropRow, overlap, kstYmd, type Grid,
} from './engine';

const fill = (g: Grid, r: number, who: 'k' | 'u', except: number[] = []) => {
  for (let c = 0; c < COLS; c++) if (!except.includes(c)) g[r][c] = { t: who };
};

describe('꼼트리스 엔진', () => {
  it('가로 6칸이 차면 그 줄을 찾고 지운다', () => {
    const g = newGrid();
    fill(g, ROWS - 1, 'u', [5]);
    const res = settle(g, { cells: [[0, 0]], o: 'u', r: ROWS - 1, c: 5 });
    expect(res.full).toEqual([ROWS - 1]);
    const g2 = removeRows(g, res.full);
    expect(g2[ROWS - 1].every((q) => q === null)).toBe(true);
    expect(g2.length).toBe(ROWS);
  });

  it('꼼이 칸 옆에 꿀됑 칸을 놓으면 꼭! 안고 빈칸 하나가 하트가 된다', () => {
    const g = newGrid();
    g[ROWS - 1][0] = { t: 'k' };
    const res = settle(g, { cells: [[0, 0]], o: 'u', r: ROWS - 1, c: 1 });
    expect(res.hug).not.toBeNull();
    expect(res.heartAt).toEqual([ROWS - 1, 2]);
    expect(g[ROWS - 1][2]).toEqual({ t: 'h' });
  });

  it('같은 주인끼리는 안지 않는다', () => {
    const g = newGrid();
    g[ROWS - 1][0] = { t: 'u' };
    const res = settle(g, { cells: [[0, 0]], o: 'u', r: ROWS - 1, c: 1 });
    expect(res.hug).toBeNull();
  });

  it('장난 구름은 두 번 놓으면 하트로 바뀐다', () => {
    const g = newGrid();
    g[5][5] = { t: 'c', n: 2 };
    settle(g, { cells: [[0, 0]], o: 'u', r: ROWS - 1, c: 0 });
    expect(g[5][5]).toEqual({ t: 'c', n: 1 });
    const res = settle(g, { cells: [[0, 0]], o: 'u', r: ROWS - 2, c: 0 });
    expect(g[5][5]).toEqual({ t: 'h' });
    expect(res.turned).toEqual([[5, 5]]);
  });

  it('판 위로 삐져나오면 over', () => {
    const g = newGrid();
    expect(settle(g, { cells: [[0, 0], [1, 0]], o: 'k', r: -1, c: 0 }).over).toBe(true);
  });

  it('꿀방울은 빈칸을 덮은 가장 낮은 뚜껑을 녹인다', () => {
    const g = newGrid();
    g[ROWS - 2][3] = { t: 'k' };
    expect(meltTarget(g)).toEqual([ROWS - 2, 3]);
  });

  it('heartSpot 은 하나만 빈 줄을 먼저 고른다', () => {
    const g = newGrid();
    fill(g, ROWS - 1, 'k', [1, 2]);
    fill(g, ROWS - 2, 'u', [4]);
    expect(heartSpot(g)).toEqual([ROWS - 2, 4]);
  });

  it('구름은 위에서 네 번째 줄 아래에만 놓는다', () => {
    const g = newGrid();
    for (let c = 0; c < COLS; c++) for (let r = 2; r < ROWS; r++) g[r][c] = { t: 'u' };
    expect(cloudSpot(g, rng32(1))).toBeNull();
    const g2 = newGrid();
    const spot = cloudSpot(g2, rng32(1));
    expect(spot?.[0]).toBe(ROWS - 1);
  });

  it('저장 글자로 바꿨다 되돌리면 같다', () => {
    const g = newGrid();
    g[0][0] = { t: 'k' }; g[3][2] = { t: 'h' }; g[9][5] = { t: 'c', n: 2 }; g[9][4] = { t: 'u' };
    const s = encodeGrid(g);
    expect(s.length).toBe(ROWS * COLS);
    expect(decodeGrid(s)).toEqual(g);
    expect(decodeGrid('엉터리')).toEqual(newGrid());
  });

  it('하루 꾸러미는 날짜가 같으면 같고 다르면 다르다', () => {
    expect(dailySeq('20261221')).toEqual(dailySeq('20261221'));
    expect(JSON.stringify(dailySeq('20261221'))).not.toBe(JSON.stringify(dailySeq('20261222')));
    expect(dailySeq('20261221')).toHaveLength(14);
  });

  it('컴퓨터 판은 판 안에 들어간다', () => {
    const g = botPlay(dailySeq('20261221'), rng32(7));
    expect(g).toHaveLength(ROWS);
    expect(overlap(g, g).length).toBeGreaterThan(0);
  });

  it('돌려도 판 밖으로 안 나가고 떨어지면 바닥에 닿는다', () => {
    const cs = rot([[0, 0], [0, 1], [0, 2]]);
    expect(cs).toEqual([[0, 0], [1, 0], [2, 0]]);
    const g = newGrid();
    expect(fits(g, cs, 0, 5)).toBe(true);
    expect(dropRow(g, cs, 0, 5)).toBe(ROWS - 3);
  });

  it('한국 날짜', () => {
    expect(kstYmd(new Date('2026-12-20T15:30:00Z'))).toBe('20261221');
    expect(kstYmd(new Date('2026-12-20T14:30:00Z'))).toBe('20261220');
  });

  it('숨 고르기는 맨 위 두 줄만 비우고 비운 칸 수를 돌려준다', () => {
    const g = newGrid();
    g[0][0] = { t: 'k' };
    g[1][3] = { t: 'c', n: 2 };
    g[2][5] = { t: 'u' };
    expect(breathe(g)).toBe(2);
    expect(g[0].every((q) => q === null)).toBe(true);
    expect(g[1].every((q) => q === null)).toBe(true);
    expect(g[2][5]).toEqual({ t: 'u' });
    expect(breathe(g)).toBe(0);
  });
});
