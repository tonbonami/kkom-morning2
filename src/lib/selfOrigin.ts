// 서버가 자기 API(/api/weather·/api/air …)를 다시 부를 때 쓸 주소.
// ⚠️ 12/4 우댕 잠금화면 「날씨 정보 없음 · 미세먼지 정보 없음」: Vercel 크론은 배포별 주소
//   (kkommorning-v2-xxxxxxxx-tonbonamis-projects.vercel.app)로 불리는데, 그 주소는 「Vercel Authentication」
//   보호라 거기로 다시 부르면 302(로그인 페이지) → JSON 이 아니어서 빈 값 → 날씨·공기 없는 칸이 갔다.
//   11/30 첫 아침 알림 「오늘은 비 소식 없어요」만 간 것도 같은 원인(그땐 7:10 빈 값 탓으로 봄).
//   그래서 *.vercel.app 배포 주소면 보호가 없는 운영 주소로 바꿔 부른다. 로컬(localhost)은 그대로.
const PROD_HOST = 'kkommorning-v2.vercel.app';

export function selfOrigin(reqUrl: string | URL): string {
  const u = new URL(reqUrl);
  if (u.hostname.endsWith('.vercel.app') && u.hostname !== PROD_HOST) return `https://${PROD_HOST}`;
  return u.origin;
}
