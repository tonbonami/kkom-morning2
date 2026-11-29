import { describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { writeWidgetDoodle } from '../src/lib/widgetPhotoServer';

describe('낙서 이벤트의 위젯 문서 쓰기', () => {
  it('받는 사람 widgetPhoto 문서를 최신 낙서로 덮어쓴다', async () => {
    const set = vi.fn(async () => undefined);
    const firestore = {
      collection: vi.fn(() => ({ doc: vi.fn(() => ({ set })) })),
    } as unknown as Pick<Firestore, 'collection'>;

    await writeWidgetDoodle(firestore, '꼼이', '우댕', '1:rs;334155,0a,0000', 1234);

    expect(firestore.collection).toHaveBeenCalledWith('widgetPhoto');
    expect(set).toHaveBeenCalledWith({
      kind: 'doodle', doodle: '1:rs;334155,0a,0000', from: '우댕', atMs: 1234,
    });
  });
});
