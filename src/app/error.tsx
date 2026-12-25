'use client';

import ScreenBroken from '@/components/ScreenBroken';

export default function Error({ error }: { error: Error & { digest?: string } }) { return <ScreenBroken error={error} />; }
