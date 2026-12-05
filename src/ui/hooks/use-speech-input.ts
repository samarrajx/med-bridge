'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface SpeechWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const subscribeNoop = () => () => {};

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as SpeechWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Progressive Web Speech API hook for capturing caregiver voice notes safely.
 */
export function useSpeechInput(onTranscript: (text: string) => void) {
  const supported = useSyncExternalStore(
    subscribeNoop,
    () => getSpeechConstructor() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const toggleListening = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechConstructor();
    if (!Ctor) return;

    const instance = new Ctor();
    instance.continuous = true;
    instance.interimResults = false;
    instance.lang = 'en-US';
    instance.onresult = (event) => {
      const startIndex = event.resultIndex ?? 0;
      const parts: string[] = [];
      for (let i = startIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i]?.[0]?.transcript;
        if (chunk) parts.push(chunk.trim());
      }
      if (parts.length > 0) onTranscriptRef.current(parts.join(' '));
    };
    instance.onerror = () => setListening(false);
    instance.onend = () => setListening(false);

    try {
      recognitionRef.current = instance;
      instance.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [listening]);

  return { supported, listening, toggleListening };
}
