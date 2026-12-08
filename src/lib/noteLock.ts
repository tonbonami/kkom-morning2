// 노트별 잠금 — 잠근 노트는 열 때마다 Face ID(안 되면 기기 암호)를 묻는다. 빌드 86부터(사이담 05221d3 이식, 12/8).
//
// ⚠️ **화면 가리개지 암호화가 아니다.** 본문은 다른 노트처럼 Firestore 에 그대로 있다.
//    막는 건 「잠금 풀린 내 폰을 누가 집었을 때」다. 그래서 화면 문구에 「암호화」「아무도 못 봐요」를 쓰지 않는다.
// ⚠️ 웹·85 이하 앱에는 이 기능이 없다(NoteLock 플러그인이 바이너리에 없다).
//    거기서는 잠그기 단추를 숨기고, 이미 잠긴 노트는 「아이폰 앱에서 열 수 있어요」로 막는다.
// ⚠️ registerPlugin 프록시를 async 함수에서 return 하지 말 것(then 대기 함정 — memory gotcha-capacitor-plugin-thenable). 여기서 바로 부른다.
import { isDemo } from './demo';

export type NoteLockKind = 'faceID' | 'touchID' | 'passcode' | 'none';
/** null = 이 기기에선 잠금을 못 쓴다(웹·옛 앱) */
export type NoteLockSupport = { available: boolean; kind: NoteLockKind } | null;
export type NoteUnlockResult = 'ok' | 'cancel' | 'failed' | 'unavailable';

type Bridge = {
  info(): Promise<{ available: boolean; kind: string }>;
  authenticate(o: { reason: string }): Promise<{ ok: boolean; why?: string }>;
};

export async function noteLockSupport(): Promise<NoteLockSupport> {
  if (isDemo()) return null;
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('NoteLock')) return null;
    const r = await (registerPlugin('NoteLock') as Bridge).info();
    const k = r?.kind;
    const kind: NoteLockKind = k === 'faceID' || k === 'touchID' || k === 'passcode' ? k : 'none';
    return { available: r?.available === true, kind };
  } catch { return null; }
}

/** Face ID 창을 띄운다. 한 번만 부른다 — 다시 부르면 창이 두 번 뜬다. */
export async function unlockNoteWithDevice(reason = '잠긴 노트 열기'): Promise<NoteUnlockResult> {
  try {
    const { registerPlugin } = await import('@capacitor/core');
    const r = await (registerPlugin('NoteLock') as Bridge).authenticate({ reason });
    if (r?.ok) return 'ok';
    return r?.why === 'cancel' ? 'cancel' : r?.why === 'unavailable' ? 'unavailable' : 'failed';
  } catch { return 'failed'; }
}

/** 「Face ID로 열기」 같은 말에 쓸 이름 */
export function lockWord(kind: NoteLockKind | undefined): string {
  return kind === 'faceID' ? 'Face ID' : kind === 'touchID' ? 'Touch ID' : '기기 암호';
}
