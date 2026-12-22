import { useCallback, useEffect, useRef, useState } from 'react';
import { plain } from './text';
import own from './english.module.css';

// English read aloud by the voice the reader's own device has (Web Speech API): nothing is recorded, sent or stored by the site.
// `ready` is false where the device has no English voice; the pages then leave the buttons out and show the words instead.
export function useSpeech() {
  const [ready, setReady] = useState(false);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    const find = () => {
      const voices = synth.getVoices().filter(v => /^en\b|^en[-_]/i.test(v.lang));
      const american = voices.filter(v => /^en[-_]us/i.test(v.lang));
      voice.current = american.find(v => v.default) ?? american.find(v => /samantha|google|natural|aria|jenny/i.test(v.name)) ?? american[0] ?? voices[0] ?? null;
      setReady(Boolean(voice.current));
    };
    find();
    synth.addEventListener?.('voiceschanged', find);
    return () => { synth.removeEventListener?.('voiceschanged', find); synth.cancel(); };
  }, []);
  const say = useCallback((lines: string | readonly string[], slow = false) => {
    const synth = window.speechSynthesis;
    if (!synth || !voice.current) return;
    synth.cancel();
    for (const line of typeof lines === 'string' ? [lines] : lines) {
      const utterance = new SpeechSynthesisUtterance(plain(line).replaceAll('...', ' ').replace(/\( ?\d* ?\)/g, ','));
      utterance.voice = voice.current;
      utterance.lang = voice.current.lang;
      utterance.rate = slow ? 0.6 : 0.9;
      synth.speak(utterance);
    }
  }, []);
  return { ready, say };
}
export type Speech = ReturnType<typeof useSpeech>;

export function SpeakButton({ speech, text, slow, label }: { speech: Speech; text: string | readonly string[]; slow?: boolean; label?: string }) {
  if (!speech.ready) return null;
  return <button type="button" className={own.speak} onClick={() => speech.say(text, slow)} aria-label={label ? undefined : '英文を聞く'}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" />{!slow && <path d="M18.5 5.5a9 9 0 0 1 0 13" />}
    </svg>
    {label}
  </button>;
}
