import { describe, expect, it } from 'vitest';
import { selfOrigin } from './selfOrigin';

describe('selfOrigin', () => {
  it('크론이 부른 배포별 주소는 운영 주소로 바꾼다(배포 보호 302 피하기)', () => {
    expect(selfOrigin('https://kkommorning-v2-dh6fmbvr3-tonbonamis-projects.vercel.app/api/notify-morning')).toBe('https://kkommorning-v2.vercel.app');
  });
  it('운영 주소·로컬은 그대로', () => {
    expect(selfOrigin('https://kkommorning-v2.vercel.app/api/notify-morning?dry=1')).toBe('https://kkommorning-v2.vercel.app');
    expect(selfOrigin('http://localhost:3000/api/notify-air')).toBe('http://localhost:3000');
  });
});
