// 꼼톡 말 효과 그림 미리 받기 — 한 줄로 세워 두 장씩 차례로.
//
// 예전엔 꼼톡을 열자마자 효과마다 그림을 한꺼번에 받고 풀었다. 12/19 재 보니 88장·1.4MB 가 같은 순간에 떴다
// (우댕 「액션워드 많이 들어가서 느려지는거 아니야?」). 말 맞히기는 메시지 하나에 규칙 18개를 다 돌려도 0.002ms 라
// 상관없고, 느려질 수 있는 건 이 그림 몰림이다 — 꼼톡 여는 순간 메시지·사진·이모티콘과 망을 나눠 쓰고, 한꺼번에 풀면 메모리도 튄다.
// 그래서 꼼톡이 열린 뒤 잠깐 쉬었다가(대화가 먼저 뜨게) 두 장씩 받는다. 한 번 받은 주소는 앱을 끌 때까지 다시 안 받는다.
// 효과가 미리 받기 전에 터지면 그 효과 그림은 화면에 붙는 순간 바로 받는다(조금 늦게 뜰 뿐 빠지지 않음).

const START_DELAY_MS = 1800;
const PARALLEL = 2;

const seen = new Set<string>();
const queue: string[] = [];
let running = 0;
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function loadOne(src: string): Promise<unknown> {
  const im = new Image();
  im.decoding = 'async';
  im.src = src;
  if (typeof im.decode === 'function') return im.decode().catch(() => {});
  return new Promise((res) => { im.onload = im.onerror = res; });
}

function pump() {
  while (running < PARALLEL && queue.length) {
    const src = queue.shift()!;
    running++;
    void loadOne(src).finally(() => { running--; pump(); });
  }
}

/** 효과 그림 주소들을 미리 받기 줄에 넣는다. 처음 부른 뒤 START_DELAY_MS 쉬고 두 장씩 받는다. */
export function preloadFx(srcs: readonly string[]) {
  if (typeof window === 'undefined') return;
  for (const s of srcs) {
    if (!s || seen.has(s)) continue;
    seen.add(s);
    queue.push(s);
  }
  if (started) { pump(); return; }
  if (timer) return;
  timer = setTimeout(() => { started = true; timer = null; pump(); }, START_DELAY_MS);
}
