import { describe, expect, it } from 'vitest';
import { fitWidgetPhotoSize } from '../src/lib/widgetPhotoImage';
import { validateWidgetPhotoBody } from '../src/lib/widgetPhotoRequest';

describe('위젯 사진 줄이기', () => {
  it('가로 사진의 긴 변을 1080px로 줄인다', () => {
    expect(fitWidgetPhotoSize(4000, 3000)).toEqual({ width: 1080, height: 810 });
  });

  it('세로 사진의 비율을 보존하고 작은 사진은 키우지 않는다', () => {
    expect(fitWidgetPhotoSize(2000, 4000)).toEqual({ width: 540, height: 1080 });
    expect(fitWidgetPhotoSize(640, 480)).toEqual({ width: 640, height: 480 });
  });
});

describe('/api/widget-photo 입력', () => {
  it('두 사람의 photo 요청만 받는다', () => {
    expect(validateWidgetPhotoBody({ from: '우댕', kind: 'photo' })).toBe(true);
    expect(validateWidgetPhotoBody({ from: '꼼이', kind: 'photo' })).toBe(true);
    expect(validateWidgetPhotoBody({ from: '누구', kind: 'photo' })).toBe(false);
    expect(validateWidgetPhotoBody({ from: '우댕', kind: 'doodle' })).toBe(false);
  });
});
