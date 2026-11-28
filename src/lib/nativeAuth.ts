import { isDemo } from './demo';

type NativeAuthPayload = { refreshToken: string; uid: string; apiKey: string };

export async function syncNativeAuth(payload: NativeAuthPayload): Promise<void> {
  if (isDemo()) return;
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const bridge = registerPlugin('AuthBridge') as { sync(o: NativeAuthPayload): Promise<void> };
    await bridge.sync(payload);
  } catch (error) {
    console.warn('네이티브 인증 열쇠 전달 실패:', error);
  }
}

export async function clearNativeAuth(): Promise<void> {
  if (isDemo()) return;
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const bridge = registerPlugin('AuthBridge') as { clear(): Promise<void> };
    await bridge.clear();
  } catch { /* 네이티브가 아니거나 옛 앱이면 무시 */ }
}
