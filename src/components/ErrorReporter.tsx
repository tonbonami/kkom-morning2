'use client';

// 화면마다 한 번 — 폰에서 난 오류를 우댕에게 알리고(lib/clientReport), 서버로 보내는 쓰기에 열쇠를 싣는다(lib/apiFetch).
import { installApiFetch } from '@/lib/apiFetch';
import { installClientReport } from '@/lib/clientReport';

if (typeof window !== 'undefined') { installClientReport(); installApiFetch(); }

export default function ErrorReporter() { return null; }
