// 「포즈 그림으로 보내기」 — 사진 장면을 귀여운 그림으로 다시 그리고, 그 상황에 맞는 포즈로 보낸 사람 캐릭터를 넣는다.
// 우댕 2026-11-30 「사진 상황에 맞게 꿀됑, 꼼이가 포즈 취하는거 … 하루 최대 2건 제한」 → 「꼬미지랑 같은거 쓰자」(OpenAI).
// 11/29 Codex 시험(kkom-upgrade/art/photochar — 카페·지하철·사무실·눈길) 요청문을 한 장·정사각으로 옮겼다.
// 서버·클라이언트 둘 다 쓰는 순수 값만(파이어베이스·fetch 없음).

export type PosePerson = '우댕' | '꼼이';

/** 한 사람 하루(한국 날짜) 최대 — 실패한 그리기는 돌려준다. */
export const POSE_DAILY_LIMIT = 2;

/** 꼬미지 스튜디오와 같은 모델·품질(KKOM_IMAGE_MODEL 로 바꿀 수 있다). */
export const POSE_MODEL_DEFAULT = 'gpt-image-2.5-sunburst';
export const POSE_QUALITY = 'medium';
export const POSE_SIZE = '1024x1024';

/** 참고 그림 — 위젯 브이 그림(글자 없고 온몸이 보임).
 *  ⚠️ 11/30 첫 시험: d-okay(두 팔을 머리 위로 동그라미)를 줬더니 그 팔을 머리 위 분홍 리본으로 그렸고,
 *     꼼이 hi-still 엔 「안녕!」 글자가 있어 글자가 섞일 위험 → 둘 다 브이 그림으로 바꿈. */
export const POSE_CHAR: Record<PosePerson, { name: string; ref: string; desc: string }> = {
  우댕: {
    name: '꿀됑',
    // 12/14 우댕 「꿀됑이 너무 뚱뚱하게 나와」 → 브이 그림(윙크·큰 머리·공 배)을 그대로 베껴서, 포즈 전용으로 서 있는 담담한 꿀됑을 따로 그림
    //   (헐·꼼이 해방 비율, 원본 art/kkuldaeng/poseref). 브이 그림 kkul-v 는 보내기 화면·앨범 아이콘으로 계속 쓴다.
    ref: '/emo/vpose/kkul-ref.webp',
    desc: 'a baby pig wearing a yellow-and-brown striped bee vest with little wings and a bee antenna headband',
  },
  꼼이: {
    name: '꼼이',
    ref: '/emo/vpose/kkom-v.webp',
    desc: 'a fluffy white/cream Maltipoo puppy with pink cheeks',
  },
};

/** 한국 날짜 'YYYY-MM-DD' */
export function kstDay(now = Date.now()): string {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
}

/** 오늘 쓴 횟수(저장된 값이 다른 날이면 0). */
export function usedToday(saved: { day?: unknown; used?: unknown } | undefined, today: string): number {
  if (!saved || saved.day !== today) return 0;
  const n = Number(saved.used);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 한 번 더 그려도 되나 — 된다면 쓴 뒤의 값. */
export function takePose(saved: { day?: unknown; used?: unknown } | undefined, today: string, limit = POSE_DAILY_LIMIT):
  { ok: true; used: number; left: number } | { ok: false; used: number; left: 0 } {
  const used = usedToday(saved, today);
  if (used >= limit) return { ok: false, used, left: 0 };
  return { ok: true, used: used + 1, left: limit - used - 1 };
}

/** 이미지 1 = 폰 사진, 이미지 2 = 보낸 사람 캐릭터. 글자·사람 금지, 정사각, 캐릭터는 가운데보다 살짝 위(위젯 크기마다 잘리는 곳이 달라서). */
export function posePrompt(from: PosePerson): string {
  const c = POSE_CHAR[from];
  return [
    'Redraw the attached phone photo (image 1) as a cute illustration for a private couple app, and put the character from image 2 inside the scene.',
    `Image 2 is "${c.name}": ${c.desc}. Match this exact character design — face, colors, outfit, proportions. Image 2 shows the design only: do not copy its pose or facial expression, and do not add accessories that are not in it (no bows or ribbons).`,
    // 12/14 우댕 「꿀됑이 너무 뚱뚱하게 나와」 — 머리를 키우고 배를 공처럼 부풀리는 쪽으로 흘러서, 비율을 따로 못 박는다.
    `- Keep ${c.name}'s body proportions exactly as in image 2: do not make the head bigger or the body rounder, chubbier or wider than image 2.`,
    '- Show the character\'s whole body, or at least down to the hips — never hide most of the body behind a counter, table or frame so that only a round head and belly show.',
    '',
    '- Keep the photo\'s composition, camera angle, objects and lighting recognizable, so the partner thinks "that\'s exactly where you are". Simplify details, but don\'t invent a different place.',
    '- Redraw the whole scene in the character\'s style: soft pastel digital illustration, gentle shading, warm and cozy, clean edges — like premium Korean emoticon art. Not photorealistic, not a 3D render.',
    '- Give the character a pose and action that fits what is happening in the photo (eating if there is food, holding an umbrella in the rain, sipping a drink at a cafe, waving on a trip, sleepy at a desk at night, and so on). Happy and expressive, facing the viewer.',
    '- Character about 40% of the image height, placed slightly above the center so it stays visible when the image is cropped for small and wide widgets. Keep the bottom fifth of the image free of important details.',
    '- Leave out any real people from the photo — the character takes their place.',
    '- ABSOLUTELY NO TEXT anywhere: no letters, numbers, signs, speech bubbles, logos or watermarks. Screens and papers blank or abstract.',
    '- Square image.',
  ].join('\n');
}
