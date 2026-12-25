'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { takeNoteForLetter } from '@/lib/notes';
import { clearLetterDraft, readLetterDraft, saveLetterDraft } from '@/lib/letterDraft';
import { sendLetter, uploadVoice, nameFromCode, partnerOf, type Doodle } from '@/lib/letters';
import { feedback } from '@/lib/feedback';
import { emoticonSetsFor, getEmoticonsByIds } from '@/lib/emoticons';
import { signFor } from '@/lib/letterSign';
import { ANIMATED_STICKERS, getAnimatedSticker } from '@/lib/animatedStickers';
import DoodlePad, { type DoodleData } from '@/components/DoodlePad';
import { splitMini, miniItemsFor, insertMiniToken, SAIDAMI_STICKERS } from '@/lib/miniEmoticons';
import { useEmoPrefs, withOrder, LETTER_SET_TO_PACK } from '@/lib/emoPrefs';
import { isDemo } from '@/lib/demo';
import { formatKstLocale, kstParts } from '@/lib/kst';
import { LetterComposeScreen, type LetterTool } from '@/components/letter/LetterComposeScreen';
import { LetterEditor } from '@/components/letter/LetterEditor';
import { MiniEmoticonSheet } from '@/components/letter/MiniEmoticonSheet';
import { LetterVoicePanel } from '@/components/letter/LetterVoicePanel';
import { LetterSchedulePanel } from '@/components/letter/LetterSchedulePanel';
import { LetterStickerPanel } from '@/components/letter/LetterStickerPanel';
import { LetterPaper } from '@/components/letter/LetterPaper';
import { LetterPaperPanel } from '@/components/letter/LetterPaperPanel';
import { LETTER_PAPERS, DEFAULT_PAPER_ID, paperById } from '@/lib/letterPapers';
import { LetterEmoticonSheet } from '@/components/letter/LetterEmoticonSheet';
import { LetterAnimSheet } from '@/components/letter/LetterAnimSheet';
import { LetterEnclosures } from '@/components/letter/LetterEnclosures';
import { LetterMoodPanel } from '@/components/letter/LetterMoodPanel';
import { isLetterMood, letterMoodById, type LetterMood } from '@/lib/letterMoods';

const MAX_REC_SEC = 30;
const MAX_EMOTICONS_PER_LETTER = 3;

export default function NewLetterPage() {
  const router = useRouter();
  const [me, setMe] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [scheduled, setScheduled] = useState(false);
  const [openAtStr, setOpenAtStr] = useState('');

  // 음성 편지 — Storage 업로드 흐름: Blob을 그대로 들고 있다가 보낼 때만 업로드
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceMime, setVoiceMime] = useState<string>('audio/webm');
  const [voiceDuration, setVoiceDuration] = useState<number>(0);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string>('');
  const [recording, setRecording] = useState(false);
  const [secLeft, setSecLeft] = useState(MAX_REC_SEC);
  const [playing, setPlaying] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recStartRef = useRef<number>(0); // 녹음 시작 시각(ms) — duration 정확 계산용
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const voice = voiceBlob; // canSend 등에서 사용 (boolean처럼)

  // 손글씨 — DoodlePad compose 모드가 onChange로 데이터 보내옴
  const [doodle, setDoodle] = useState<DoodleData | null>(null);
  const [showEmoticonSheet, setShowEmoticonSheet] = useState(false);
  const [activeEmoticonSetId, setActiveEmoticonSetId] = useState('');
  const [selectedEmoticonIds, setSelectedEmoticonIds] = useState<string[]>([]);
  // 움직이는 포차코 스티커 — 선택된 id 하나 (없으면 null) + 선택 시트
  const [animatedSticker, setAnimatedSticker] = useState<string | null>(null);
  const [showAnimSheet, setShowAnimSheet] = useState(false);
  // 편지지 2탄 — 고른 편지지 id(기본 살구). 받는 사람도 이걸로 읽는다.
  const [paperId, setPaperId] = useState<string>(DEFAULT_PAPER_ID);
  // 안 고르면 기본. 본문으로 분위기를 추측하지 않고 이 값만 저장한다.
  const [mood, setMood] = useState<LetterMood>('default');
  const paper = paperById(paperId);

  useEffect(() => {
    const userStr = localStorage.getItem('kkom-user');
    if (!userStr) { router.push('/login'); return; }
    const name = nameFromCode(JSON.parse(userStr).로그인코드);
    setMe(name);
    // 쓰던 편지가 이 폰에 남아 있으면 이어서 쓴다.
    if (draftReadRef.current) return;
    draftReadRef.current = true;
    const d = readLetterDraft(name);
    if (d) {
      setBody((cur) => (cur.trim() ? `${cur}\n\n${d.body}` : d.body));
      if (d.paper) setPaperId(paperById(d.paper).id);
      if (isLetterMood(d.mood)) setMood(d.mood);
      setSelectedEmoticonIds(d.emoticonIds.slice(0, MAX_EMOTICONS_PER_LETTER));
      setAnimatedSticker(d.animatedSticker);
      setDoodle(d.doodle as DoodleData | null);
      // 예약 시각이 그 사이 지났으면 시각만 비운다 — 예약은 켜 둬서, 깜짝 편지가 말없이 바로 가지 않게.
      setScheduled(d.scheduled);
      setOpenAtStr(d.openAt && new Date(d.openAt).getTime() > Date.now() ? d.openAt : '');
      feedback('✍️ 쓰던 편지를 이어서 쓸게');
    }
    setDraftOn(true);
  }, [router]);
  const draftReadRef = useRef(false);
  const [draftOn, setDraftOn] = useState(false);
  const sentRef = useRef(false);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  useEffect(() => {
    if (!draftOn || sentRef.current) return;
    saveLetterDraft(me, { body, paper: paperId, mood, emoticonIds: selectedEmoticonIds, animatedSticker, doodle, scheduled, openAt: openAtStr });
  }, [draftOn, me, body, paperId, mood, selectedEmoticonIds, animatedSticker, doodle, scheduled, openAtStr]);

  // 노트에서 「편지로 쓰기」로 넘어왔으면 그 글로 시작한다(12/8 사이담에서 가져옴). 주소 말고 한 번 쓰고 지우는 칸이라
  // 두 번 읽히지 않는다. 쓰던 글이 있으면 덮지 않고 앞에 붙인다(이 화면은 임시본이 없어 보통 빈 칸).
  useEffect(() => {
    const fromNote = takeNoteForLetter();
    if (!fromNote) return;
    const clean = fromNote.trim();
    setBody((cur) => (cur.trim() ? `${clean}\n\n${cur}` : clean));
  }, []);

  // 정리
  useEffect(() => {
    return () => {
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      if (tickRef.current) clearInterval(tickRef.current);
      if (mrRef.current?.state === 'recording') mrRef.current.stop();
      if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const partner = me ? partnerOf(me) : '';

  // 녹음 시작 — 30초 자동 중지
  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      setError('이 브라우저는 녹음을 지원하지 않아요.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime =
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4'
        : '';
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 })
                      : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const finalMime = mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        // Claude 참고(코드리뷰 #12): 예전엔 MAX_REC_SEC - secLeft로 계산했는데
        // 이 클로저의 secLeft가 시작값(30) 고정이라 항상 duration=1이 됐음.
        // 실제 경과 시간(ms 차이)으로 정확하게.
        const elapsedSec = Math.round((Date.now() - recStartRef.current) / 1000);
        const duration = Math.min(MAX_REC_SEC, Math.max(1, elapsedSec));
        // 이전 미리듣기 URL 해제
        if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
        const url = URL.createObjectURL(blob);
        setVoiceBlob(blob);
        setVoiceMime(finalMime);
        setVoiceDuration(duration);
        setVoicePreviewUrl(url);
        setRecording(false);
        setSecLeft(MAX_REC_SEC);
        if (tickRef.current) { clearInterval(tickRef.current); tickRef.current = null; }
        if (stopTimerRef.current) { clearTimeout(stopTimerRef.current); stopTimerRef.current = null; }
      };
      mr.start();
      mrRef.current = mr;
      recStartRef.current = Date.now();
      setRecording(true);
      setSecLeft(MAX_REC_SEC);
      tickRef.current = setInterval(() => setSecLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
      stopTimerRef.current = setTimeout(() => stopRecording(), MAX_REC_SEC * 1000 + 200);
    } catch (e) {
      console.error(e);
      setError('마이크 권한이 필요해요.');
    }
  };

  const stopRecording = () => {
    if (mrRef.current?.state === 'recording') mrRef.current.stop();
  };

  const resetAudio = () => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.currentTime = 0; }
    if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
    setVoiceBlob(null);
    setVoicePreviewUrl('');
    setVoiceDuration(0);
    setPlaying(false);
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); }
    else { a.play(); setPlaying(true); }
  };

  const selectedEmoticons = getEmoticonsByIds(selectedEmoticonIds);
  // 팩 탭 — 내 캐릭터 팩 먼저(emoticonSetsFor). 탭을 아직 안 눌렀으면 첫 팩.
  //   이모티콘 관리(lib/emoPrefs.ts, 꼼톡과 같은 설정) — 숨긴 팩은 빼고, 꼼톡 서랍에서 끌어 정한 탭 순서를 입힌다.
  //   ⚠️ 이미 담은 이모티콘·받은 편지의 그림은 그대로(getEmoticonsByIds 는 설정을 안 본다).
  const emo = useEmoPrefs(me);
  // 시연 모드(공모전 영상) — 포차코(산리오) 묶음(포차코 우댕·포차코 꼼이)과 움직이는 포차코를 뺀다.
  //   「사랑 빠샤」는 11/28 꿀됑·꼼이 그림으로 바뀌어(love_bbasha) 시연에도 나온다.
  const [demo, setDemo] = useState(false);
  useEffect(() => setDemo(isDemo()), []);
  const sheetSets = useMemo(() => {
    const all = emoticonSetsFor(me).filter((set) => !(demo && set.id.startsWith('pochacco'))).map((set) => ({
      id: set.id, title: set.title, thumbUrl: set.thumbnailUrl, animated: set.animated,
      items: getEmoticonsByIds(set.emoticonIds).map((e) => ({ id: e.id, label: e.label, thumbUrl: e.thumbUrl ?? e.imageUrl })),
    }));
    const packOf = (id: string) => LETTER_SET_TO_PACK[id] ?? `letter:${id}`;   // 꼼톡에 없는 편지 팩(사랑 빠샤)은 관리 대상이 아니다
    const shown = all.filter((s) => !emo.prefs.hiddenSetIds.includes(packOf(s.id)));
    const ordered = withOrder(shown.map((s) => ({ ...s, id: packOf(s.id), setId: s.id })), emo.prefs);
    return ordered.map(({ setId, ...s }) => ({ ...s, id: setId }));
  }, [me, emo.prefs, demo]);
  const activeSheetSetId = sheetSets.some((s) => s.id === activeEmoticonSetId) ? activeEmoticonSetId : sheetSets[0]?.id || '';
  const mySign = signFor(me);

  const addEmoticon = (id: string) => {
    setError('');
    setSelectedEmoticonIds((prev) => {
      if (prev.length >= MAX_EMOTICONS_PER_LETTER) {
        feedback(`이모티콘은 ${MAX_EMOTICONS_PER_LETTER}개까지`, 'error');
        setError(`이모티콘은 한 편지에 ${MAX_EMOTICONS_PER_LETTER}개까지 보낼 수 있어요.`);
        return prev;
      }
      // 햅틱 — 톡 짧게
      import('@/lib/feedback').then(({ haptic }) => haptic(20)).catch(() => {});
      return [...prev, id];
    });
  };

  const removeSelectedEmoticon = (index: number) => {
    import('@/lib/feedback').then(({ haptic }) => haptic(15)).catch(() => {});
    setSelectedEmoticonIds((prev) => prev.filter((_, i) => i !== index));
  };

  const canSend = (body.trim().length > 0 || !!voice || !!doodle || selectedEmoticonIds.length > 0 || !!animatedSticker) && !sending && !recording && (!scheduled || !!openAtStr);

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    setError('');
    // 끊겨 있으면 저장이 끝나지 않는다 — 멈춘 줄 알고 끄지 않게 알려 준다. 글은 이 폰에 남아 있다.
    const slow = window.setTimeout(() => setError('연결이 늦어지고 있어요. 이어지면 저절로 보내요. 쓴 편지는 이 폰에 남아 있어요.'), 8000);
    try {
      let voicePayload = null;
      if (voiceBlob) {
        // Storage 업로드 — Firestore에는 짧은 URL 1개만 저장 (예전: base64 50KB → 지금: URL 100B)
        const url = await uploadVoice(voiceBlob, me);
        voicePayload = { mime: voiceMime, data: url, duration: voiceDuration };
      }
      await sendLetter(
        me,
        body,
        scheduled && openAtStr ? new Date(openAtStr) : null,
        voicePayload,
        doodle as Doodle | null,
        selectedEmoticonIds,
        animatedSticker,
        paperId,
        mood
      );
      sentRef.current = true;
      clearLetterDraft(me);
      const partner = partnerOf(me);
      feedback(scheduled ? `⏳ ${partner}한테 예약 편지 보냈어` : `📨 ${partner}한테 편지 보냈어`);
      if (aliveRef.current) router.push('/');
    } catch (e) {
      console.error('편지 전송 실패:', e);
      feedback('편지 전송 실패. 다시 해보자', 'error');
      setError('편지를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
      setSending(false);
    } finally {
      clearTimeout(slow);
    }
  };
  const goBack = () => {
    if ((voiceBlob || recording) && !sentRef.current && !confirm('녹음한 목소리는 남겨 둘 수 없어요. 그래도 나갈까요?')) return;
    router.back();
  };

  // ── 편지 새 단장 1차(2026-11-06, GPT 상의 docs/gpt-letter-upgrade-*.md · 제미나이 시안 src/components/letter/*) ──
  //   글 속 미니 이모티콘: 글자칸엔 `(사랑해)` 그대로, 보여 줄 때만 그림(src/lib/miniEmoticons.ts — 꼼톡과 같은 목록).
  //   미니 서랍을 열면 글자칸이 포커스를 잃으니, 넣을 자리(커서)를 미리 기억해 둔다(selRef).
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const selRef = useRef({ start: 0, end: 0 });
  const [miniOpen, setMiniOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<LetterTool | null>(null);
  const bodyParts = useMemo(() => splitMini(body, me), [body, me]);
  // 미니 팩을 숨기면 꼼이미니는 빠지고 내 글자 스티커만 남는다(글 속 (단어) 그림 표시는 그대로 — splitMini 는 설정을 안 본다).
  const miniItems = useMemo(() => {
    const items = miniItemsFor(me);
    if (!emo.prefs.hiddenSetIds.includes('mini')) return items;
    const sai = new Set(SAIDAMI_STICKERS.map((s) => s.image));
    return items.filter((i) => !sai.has(i.src));
  }, [me, emo.prefs.hiddenSetIds]);
  const rememberSel = () => {
    const ta = taRef.current;
    if (ta) selRef.current = { start: ta.selectionStart ?? ta.value.length, end: ta.selectionEnd ?? ta.value.length };
  };
  // 글자칸의 커서가 움직일 때마다 기억 — 미리보기를 열면 글자칸이 사라졌다 다시 생기므로 previewOpen 에도 다시 건다.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    const evs = ['select', 'keyup', 'click', 'input', 'blur'] as const;
    evs.forEach((e) => ta.addEventListener(e, rememberSel));
    return () => evs.forEach((e) => ta.removeEventListener(e, rememberSel));
  }, [previewOpen]);
  const openMini = () => { rememberSel(); taRef.current?.blur(); setMiniOpen(true); };
  const closeMini = () => {
    setMiniOpen(false);
    setPreviewOpen(false);
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (ta) { ta.focus(); ta.setSelectionRange(selRef.current.start, selRef.current.end); }
    });
  };
  const pickMini = (word: string) => {
    const { value, caret } = insertMiniToken(body, selRef.current.start, selRef.current.end, word);
    setBody(value);
    selRef.current = { start: caret, end: caret };
    import('@/lib/feedback').then(({ haptic }) => haptic(15)).catch(() => {});
  };

  const now = new Date();
  const dateText = formatKstLocale(now, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const stamp = (() => { const p = kstParts(now); return `${p.year}. ${p.month}. ${p.day}`; })();
  const animatedSt = animatedSticker ? getAnimatedSticker(animatedSticker) : undefined;
  const stickerCount = selectedEmoticonIds.length + (animatedSticker ? 1 : 0);
  const toolBadges: Partial<Record<LetterTool, string>> = {
    ...(recording ? { voice: '녹음 중' } : voiceBlob ? { voice: `${voiceDuration}초` } : {}),
    ...(doodle ? { doodle: '그림' } : {}),
    ...(stickerCount ? { sticker: `${stickerCount}` } : {}),
    ...(mood !== 'default' ? { mood: letterMoodById(mood).label } : {}),   // 기본이면 배지 없음
    ...(scheduled && openAtStr ? { schedule: (() => { const d = new Date(openAtStr); const p = kstParts(d); return `${p.month}/${p.day} ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`; })() } : {}),
  };
  const toolPanel =
    activeTool === 'voice' ? (
      <LetterVoicePanel
        state={recording ? 'recording' : voiceBlob ? 'recorded' : 'idle'}
        secLeft={secLeft}
        duration={voiceDuration}
        playing={playing}
        onStart={startRecording}
        onStop={stopRecording}
        onTogglePlay={togglePlay}
        onDelete={resetAudio}
      />
    ) : activeTool === 'doodle' ? (
      <DoodlePad mode="compose" initialData={doodle ?? undefined} onChange={(d) => setDoodle(d)} onDone={() => setActiveTool(null)} />
    ) : activeTool === 'sticker' ? (
      <LetterStickerPanel
        emoticons={selectedEmoticons.map((e) => ({ id: e.id, label: e.label, imageUrl: e.imageUrl }))}
        max={MAX_EMOTICONS_PER_LETTER}
        onAddEmoticon={() => setShowEmoticonSheet(true)}
        onRemoveEmoticon={removeSelectedEmoticon}
        animated={animatedSt ? { label: animatedSt.label, posterUrl: animatedSt.posterUrl, videoUrl: animatedSt.videoUrl } : null}
        onPickAnimated={() => setShowAnimSheet(true)}
        onRemoveAnimated={() => setAnimatedSticker(null)}
        sign={mySign}
        hideAnimated={demo}
      />
    ) : activeTool === 'paper' ? (
      <LetterPaperPanel papers={LETTER_PAPERS} value={paperId} onChange={setPaperId} />
    ) : activeTool === 'mood' ? (
      <LetterMoodPanel value={mood} onChange={setMood} />
    ) : activeTool === 'schedule' ? (
      <LetterSchedulePanel enabled={scheduled} onEnabledChange={setScheduled} value={openAtStr} onChange={setOpenAtStr} toName={partner} />
    ) : null;

  return (
    <>
      {/* 들어보기용 — 음성 칸을 접어도 재생이 끊기지 않게 화면 밖에 둔다 */}
      {voicePreviewUrl && <audio ref={audioRef} src={voicePreviewUrl} onEnded={() => setPlaying(false)} className="hidden" />}
      <LetterComposeScreen
        toName={partner}
        fromName={me}
        dateText={dateText}
        editor={
          <LetterEditor
            value={body}
            onChange={setBody}
            parts={bodyParts}
            textareaRef={taRef}
            placeholder={`${partner || '상대'}에게 전할 마음을 적어 보세요…`}
            autoFocus
            onFocus={() => { if (miniOpen) setMiniOpen(false); }}
          />
        }
        miniOpen={miniOpen}
        onToggleMini={() => (miniOpen ? closeMini() : openMini())}
        previewOpen={previewOpen}
        onTogglePreview={() => { rememberSel(); setPreviewOpen((v) => !v); }}
        preview={<LetterPaper toName={partner} fromName={me} dateText={stamp} parts={bodyParts} preview paper={paper}
          enclosures={selectedEmoticons.length > 0 || animatedSt ? (
            <LetterEnclosures
              emoticons={selectedEmoticons.map((e) => ({ id: e.id, label: e.label, imageUrl: e.imageUrl }))}
              animated={animatedSt ? { label: animatedSt.label, posterUrl: animatedSt.posterUrl, videoUrl: animatedSt.videoUrl } : null}
              voice={null}
              doodle={null}
              sign={mySign}
            />
          ) : undefined} />}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolBadges={toolBadges}
        toolPanel={toolPanel}
        miniSheet={<MiniEmoticonSheet open={miniOpen} items={miniItems} onPick={pickMini} onClose={closeMini} onOpenManager={() => router.push('/settings/emoticons')} />}
        error={error}
        canSend={canSend}
        sending={sending}
        scheduled={scheduled}
        onSend={handleSend}
        onBack={goBack}
        paper={paper}
      />
      {/* 큰 이모티콘·움직이는 포차코 고르는 창 — Gemini 시안(src/components/letter, 2026-11-07). 예전 초록·보라 창을 바꿈 */}
      <LetterEmoticonSheet
        open={showEmoticonSheet}
        sets={sheetSets}
        activeSetId={activeSheetSetId}
        onSetChange={setActiveEmoticonSetId}
        selected={selectedEmoticons.map((e) => ({ id: e.id, label: e.label, thumbUrl: e.thumbUrl ?? e.imageUrl }))}
        max={MAX_EMOTICONS_PER_LETTER}
        onAdd={addEmoticon}
        onRemove={removeSelectedEmoticon}
        onClose={() => setShowEmoticonSheet(false)}
        sign={mySign}
      />
      <LetterAnimSheet
        open={showAnimSheet}
        items={ANIMATED_STICKERS}
        selectedId={animatedSticker}
        onPick={(id) => {
          import('@/lib/feedback').then(({ haptic }) => haptic(20)).catch(() => {});
          setAnimatedSticker(id);
          setShowAnimSheet(false);
        }}
        onClose={() => setShowAnimSheet(false)}
      />
    </>
  );
}
