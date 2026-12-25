'use client';

// 바깥 틀(layout)까지 멈췄을 때
import ScreenBroken from '@/components/ScreenBroken';

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return <html lang="ko"><body style={{ margin: 0 }}><ScreenBroken error={error} /></body></html>;
}
