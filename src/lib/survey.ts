// 앱 안 짧은 설문 — 문항은 코드에 없고 Firestore surveys/{id} 에만 둔다(역 이름·직장 같은 사생활이 공개 저장소에 안 들어가게).
//  · 첫 쓰임: 꼼TX 2차를 위한 꼼이 출퇴근 설문(12/23, 우댕 「내일 아침에 꼼이한테 설문 받자 … gpt랑 혹은 다른 AI랑 상의해서」).
//    회의 기록 art/commute/survey(안티그래비티·제미나이 안 → 합친 안), 문항 글은 우댕 OK 뒤에만 Firestore 에 넣는다.
//  · surveys/{id} = { open, for: '우댕'|'꼼이', title, intro, outro, questions[] } — open 이고 for 가 나일 때만 홈에 띄운다.
//    문항마다 why(왜 묻는지)를 적으면 문항 아래에 같이 보인다.
//  · 답: surveys/{id}/answers/{udaeng|kkomi} = { answers: { [문항 id]: string | string[] }, done, updatedAt }
//  · 미리보기(?surveyPreview={id}): localStorage 'kkom-survey-draft:{id}' 의 JSON 으로 띄우고 답은 저장하지 않는다(검수·시험용).
import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { isDemo, settleDemoWrite } from './demo';
import { isPractice } from './practice';

export type SurveyAnswer = string | string[];
export interface SurveyQuestion {
  id: string;
  text: string;
  hint?: string;
  /** 왜 묻는지 — 문항 아래 작은 상자로 보인다(12/23 우댕 「왜 이걸 묻나. 이런것도 표시해줘야해」) */
  why?: string;
  type: 'single' | 'multi' | 'text';
  options?: string[];
  /** 앞 문항에서 고른 보기로 보기를 만든다(예: 「그중 제일 자주 타는 곳」). options 를 같이 주면 그 뒤에 붙는다 */
  optionsFrom?: string;
  /** 앞 문항 답이 조건에 맞을 때만 묻는다 */
  showIf?: { id: string; includes?: string; minCount?: number };
  /** 앞 문항에서 고른 보기마다 한 번씩 묻는다 — textEach 의 {보기} 자리에 그 보기를 넣고, 답은 「id:보기」 칸에.
   *  고른 게 없거나 「그 외·그때그때·모르」뿐이면 text 로 한 번만(id 그대로).
   *  text 는 {보기} 없는 일반 문장으로 둔다 — repeatFrom 을 모르는 옛 앱도 그 문장을 그대로 보여 준다. */
  repeatFrom?: string;
  textEach?: string;
  required?: boolean;
  placeholder?: string;
}
export interface Survey {
  id: string;
  open: boolean;
  for: '우댕' | '꼼이';
  title: string;
  /** 홈 카드 둘째 줄(없으면 기본 문구) */
  cardSub?: string;
  intro: string;
  outro: string;
  questions: SurveyQuestion[];
}
export interface SurveyReply { answers: Record<string, SurveyAnswer>; done: boolean }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function parseSurvey(id: string, raw: unknown): Survey | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const qs = Array.isArray(r.questions) ? r.questions : [];
  const questions: SurveyQuestion[] = [];
  for (const q of qs.slice(0, 30)) {
    if (!q || typeof q !== 'object') continue;
    const o = q as Record<string, unknown>;
    const type = o.type === 'multi' || o.type === 'text' ? o.type : 'single';
    const qid = str(o.id, 40);
    const text = str(o.text, 200);
    if (!qid || !text) continue;
    const si = o.showIf && typeof o.showIf === 'object' ? (o.showIf as Record<string, unknown>) : null;
    questions.push({
      id: qid, text, type,
      hint: str(o.hint, 200) || undefined,
      why: str(o.why, 200) || undefined,
      options: Array.isArray(o.options) ? o.options.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 80)).slice(0, 12) : undefined,
      optionsFrom: str(o.optionsFrom, 40) || undefined,
      repeatFrom: str(o.repeatFrom, 40) || undefined,
      textEach: str(o.textEach, 200) || undefined,
      showIf: si && typeof si.id === 'string'
        ? { id: si.id, includes: typeof si.includes === 'string' ? si.includes : undefined, minCount: typeof si.minCount === 'number' ? si.minCount : undefined }
        : undefined,
      required: o.required === true,
      placeholder: str(o.placeholder, 80) || undefined,
    });
  }
  if (!questions.length) return null;
  return {
    id,
    open: r.open === true,
    for: r.for === '우댕' ? '우댕' : '꼼이',
    title: str(r.title, 60) || '설문',
    cardSub: str(r.cardSub, 60) || undefined,
    intro: str(r.intro, 300),
    outro: str(r.outro, 300),
    questions,
  };
}

const VAGUE = /그때그때|모르/;
const asList = (a: SurveyAnswer | undefined): string[] => (Array.isArray(a) ? a : a ? [a] : []);

/** 지금 답으로 물을 문항만 — showIf 를 따르고, optionsFrom 은 앞 답으로 보기를 채운다(보기가 하나 이하면 건너뜀) */
export function activeQuestions(s: Survey, answers: Record<string, SurveyAnswer>): SurveyQuestion[] {
  const out: SurveyQuestion[] = [];
  for (const q of s.questions) {
    if (q.showIf) {
      const got = asList(answers[q.showIf.id]);
      if (q.showIf.includes !== undefined && !got.includes(q.showIf.includes)) continue;
      if (q.showIf.minCount !== undefined && got.length < q.showIf.minCount) continue;
    }
    if (q.repeatFrom) {
      const picks = asList(answers[q.repeatFrom]).filter((x) => !VAGUE.test(x) && !/그 외/.test(x)).slice(0, 4);
      const each = q.textEach ?? q.text;
      if (!picks.length || !each.includes('{보기}')) out.push(q);
      else for (const p of picks) out.push({ ...q, id: `${q.id}:${p}`, text: each.replaceAll('{보기}', p) });
      continue;
    }
    if (q.optionsFrom) {
      const opts = asList(answers[q.optionsFrom]).filter((x) => !VAGUE.test(x) && !/그 외/.test(x));
      if (opts.length < 2) continue;
      out.push({ ...q, options: [...opts, ...(q.options ?? [])] }); // options 는 뒤에 붙는 보기(예: 「비슷해요」)
      continue;
    }
    out.push(q);
  }
  return out;
}

/** Firestore REST 값 → 보통 값(미리보기에서 문항 읽을 때만) */
function fromRest(v: unknown): unknown {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if ('stringValue' in o) return o.stringValue;
  if ('booleanValue' in o) return o.booleanValue;
  if ('integerValue' in o) return Number(o.integerValue);
  if ('doubleValue' in o) return o.doubleValue;
  if ('arrayValue' in o) return (((o.arrayValue as { values?: unknown[] })?.values) ?? []).map(fromRest);
  if ('mapValue' in o) {
    const f = ((o.mapValue as { fields?: Record<string, unknown> })?.fields) ?? {};
    return Object.fromEntries(Object.entries(f).map(([k, x]) => [k, fromRest(x)]));
  }
  return null;
}

const whoKey = (me: '우댕' | '꼼이') => (me === '우댕' ? 'udaeng' : 'kkomi');
const DRAFT_KEY = (id: string) => `kkom-survey-draft:${id}`;

/** 설문 하나 — 열려 있고 내 차례면 survey 가 온다. preview 면 localStorage 초안으로(저장 안 함). */
export function useSurvey(id: string, me: '우댕' | '꼼이' | null, preview = false): {
  survey: Survey | null;
  reply: SurveyReply | null;
  save: (answers: Record<string, SurveyAnswer>, done: boolean) => Promise<boolean>;
} {
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [reply, setReply] = useState<SurveyReply | null>(null);

  useEffect(() => {
    if (preview) {
      let raw: string | null = null;
      try { raw = localStorage.getItem(DRAFT_KEY(id)); } catch { /* */ }
      if (raw) {
        try { setSurvey(parseSurvey(id, { ...JSON.parse(raw), open: true })); } catch { setSurvey(null); }
        return;
      }
      // 기기 안 초안이 없으면 넣어 둔 문항을 읽기만(시연 모드는 Firestore 네트워크를 꺼 두므로 REST 로) — 피클 검수용
      let alive = true;
      const pid = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      if (pid) {
        fetch(`https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/surveys/${encodeURIComponent(id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => { if (alive) setSurvey(j?.fields ? parseSurvey(id, { ...(fromRest({ mapValue: { fields: j.fields } }) as object), open: true }) : null); })
          .catch(() => { if (alive) setSurvey(null); });
      }
      return () => { alive = false; };
    }
    if (!me || isDemo()) return;
    const offS = onSnapshot(doc(db, 'surveys', id), (snap) => setSurvey(parseSurvey(id, snap.data())), () => setSurvey(null));
    const offR = onSnapshot(doc(db, 'surveys', id, 'answers', whoKey(me)), (snap) => {
      const d = snap.data();
      if (!d) { setReply(null); return; }
      const answers: Record<string, SurveyAnswer> = {};
      const a = d.answers && typeof d.answers === 'object' ? (d.answers as Record<string, unknown>) : {};
      for (const [k, v] of Object.entries(a)) {
        if (typeof v === 'string') answers[k] = v;
        else if (Array.isArray(v)) answers[k] = v.filter((x): x is string => typeof x === 'string');
      }
      setReply({ answers, done: d.done === true });
    }, () => setReply(null));
    return () => { offS(); offR(); };
  }, [id, me, preview]);

  const save = useCallback(async (answers: Record<string, SurveyAnswer>, done: boolean) => {
    setReply({ answers, done });
    if (preview || !me || isPractice()) return true; // 미리보기·연습 모드는 화면에서만
    try {
      await settleDemoWrite(setDoc(doc(db, 'surveys', id, 'answers', whoKey(me)), { answers, done, by: me, updatedAt: serverTimestamp() }, { merge: true }));
      return true;
    } catch {
      return false;
    }
  }, [id, me, preview]);

  return { survey, reply, save };
}
