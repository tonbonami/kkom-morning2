// 앱 잠금(Face ID) 켜고 끄기 — 사이담 lib/appLock.ts 를 꼼모닝 식으로(11/29 우댕 「앱 잠금 켜고 끄기도 진행해」).
// ⚠️ 기기 설정이다(네이티브 앱그룹 UserDefaults appLockOn). 계정이 아니라 폰에 딸린다.
// ⚠️ 웹(브라우저)엔 잠금 자체가 없다 → 'web'. 아이폰이지만 옛 빌드(80 전)면 플러그인이 없다 → 'old'(켜고 끌 수 없다는 안내만).
// ⚠️ registerPlugin 프록시를 async 함수에서 return 하지 말 것(then 대기 함정 — memory gotcha-capacitor-plugin-thenable). 여기서 바로 부른다.

export type LockSupport = 'native' | 'old' | 'web';

export async function lockSupport(): Promise<LockSupport> {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return 'web';
    return Capacitor.isPluginAvailable('AppLock') ? 'native' : 'old';
  } catch { return 'web'; }
}

/** 지금 켜져 있나. 못 물어보면 null. */
export async function getLock(): Promise<boolean | null> {
  try {
    const { registerPlugin } = await import('@capacitor/core');
    const r = await (registerPlugin('AppLock') as { getLock(): Promise<{ on: boolean }> }).getLock();
    return typeof r?.on === 'boolean' ? r.on : null;
  } catch { return null; }
}

/** 켜거나 끈다. 바뀐 뒤의 실제 상태(못 하면 null). */
export async function setLock(on: boolean): Promise<boolean | null> {
  try {
    const { registerPlugin } = await import('@capacitor/core');
    const r = await (registerPlugin('AppLock') as { setLock(o: { on: boolean }): Promise<{ on: boolean }> }).setLock({ on });
    return typeof r?.on === 'boolean' ? r.on : null;
  } catch { return null; }
}
