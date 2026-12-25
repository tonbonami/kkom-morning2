// 톡 한 줄 미리보기 — 홈 카드와 답장이 같이 쓴다. (꼼톡 화면을 통째로 부르지 않게 따로 둠, 12/25)
import type { ChatMessage } from './chat';
import { igPost } from './instagram';
import { firstUrl, youTubeId } from './links';
import { SAIDAMI_STICKERS, TEXT_STICKER_BY_SENDER } from './miniEmoticons';

// 글 속 단어 이모티콘 → 그림
export const TEXT_STICKERS: Record<string, string> = {
  '야호': '/pochacco/pochacco_yaho.png',
  '사랑해': '/pochacco_couple/love.png',
  '보고파': '/pochacco_couple/miss.png',
  '굿모닝': '/pochacco_couple/morning.png',
  '토닥토닥': '/pochacco_couple/pat.png',
  '뽀뽀': '/pochacco_couple/kiss.png',
  '헹가래': '/pochacco_couple/cheer.png',
  '날아가자': '/pochacco_couple/heli.webp',
  // 진짜 동영상 스티커 (편지처럼 MP4 재생) — 데모: 기존 편지 포차코 영상
  '하트': '/letter-stickers/pochacco-heart.mp4',
  '장미': '/letter-stickers/pochacco-rose.mp4',
};

export const EMO_RE = /\[\[e:([a-z]+)\]\]/g;
// (단어) 매칭 = 꼼이미니 단어 + 커플 텍스트스티커 + 보낸 사람별 단어(중복 제거). 손으로 쳐도 그림이 된다.
const STICKER_ALT = [...new Set([
  ...SAIDAMI_STICKERS.map((s) => s.word), ...Object.keys(TEXT_STICKERS),
  ...Object.values(TEXT_STICKER_BY_SENDER).flatMap((m) => Object.keys(m)),
])].join('|');
// [[e:id]] 포차코 미니 OR (단어) 스티커 둘 다 매칭
export const RICH_RE = new RegExp(`\\[\\[e:([a-z]+)\\]\\]|\\((${STICKER_ALT})\\)`, 'g');
const STICKER_RE = new RegExp(`\\((${STICKER_ALT})\\)`, 'g');

// 답장 미리보기/푸시용 — 미니는 🐶, 텍스트 스티커는 괄호만 벗겨 단어로.
function stripEmo(text: string): string {
  return text.replace(EMO_RE, '🐶').replace(STICKER_RE, '$1');
}

export function preview(m: ChatMessage): string {
  if (m.sticker) return m.text?.trim() ? `이모티콘 ${m.text.trim().slice(0, 40)}` : '이모티콘';
  if (m.videoUrl) return '동영상';
  if (m.imageUrls && m.imageUrls.length > 1) return `사진 ${m.imageUrls.length}장`;
  if (m.imageUrl) return '사진';
  if (m.audioUrl) return '음성 메시지';
  // 링크는 주소 그대로 노출하지 않고 종류 라벨로 — 홈 꼼톡 미리보기/답장 미리보기 공통.
  const url = firstUrl(m.text);
  if (url) {
    const tag = youTubeId(url) ? '▶️ 유튜브 영상' : igPost(url) ? '📷 인스타그램' : '🔗 링크';
    const rest = stripEmo(m.text.replace(/https?:\/\/[^\s<]+/gi, '').trim());
    return rest ? `${rest} ${tag}` : tag;
  }
  return stripEmo(m.text);
}
