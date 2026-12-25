// 끊긴 동안의 저장 — Firestore 쓰기는 연결될 때까지 끝나지 않는다. 그대로 기다리면 창이 안 닫히거나 한 번 더 누르게 된다(12/25 점검).
export const QUEUED_TEXT = '연결되면 저장할게요. 앱을 끄지 말아 주세요';

/** ms 안에 끝나면 'saved', 아직이면 'queued'(쓰기는 계속 줄 서 있다). 그 전에 거절되면 그대로 던지고, 'queued' 뒤에 거절되면 onLateFail 을 부른다. */
export function settleWithin(job: Promise<unknown>, onLateFail?: (e: unknown) => void, ms = 5000): Promise<'saved' | 'queued'> {
  return new Promise((resolve, reject) => {
    let late = false;
    const t = setTimeout(() => { late = true; resolve('queued'); }, ms);
    job.then(
      () => { clearTimeout(t); if (!late) resolve('saved'); },
      (e) => { clearTimeout(t); if (late) onLateFail?.(e); else reject(e); },
    );
  });
}
