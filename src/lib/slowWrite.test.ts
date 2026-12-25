import { describe, expect, it, vi } from 'vitest';
import { settleWithin } from './slowWrite';

describe('settleWithin', () => {
  it('제때 끝나면 saved, 거절되면 그대로 던진다', async () => {
    expect(await settleWithin(Promise.resolve(1), undefined, 50)).toBe('saved');
    await expect(settleWithin(Promise.reject(new Error('안 됨')), undefined, 50)).rejects.toThrow('안 됨');
  });
  it('늦으면 queued, 뒤에 거절되면 알려 준다', async () => {
    const late = vi.fn();
    let fail: (e: Error) => void = () => {};
    const job = new Promise((_, rej) => { fail = rej; });
    expect(await settleWithin(job, late, 10)).toBe('queued');
    expect(late).not.toHaveBeenCalled();
    fail(new Error('늦게'));
    await new Promise((r) => setTimeout(r, 0));
    expect(late).toHaveBeenCalledOnce();
  });
});
