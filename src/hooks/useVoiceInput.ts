import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSpeechRecognitionLocale,
  mapMediaErrorToVoiceType,
  mapSpeechErrorToType,
  VoiceErrorType,
} from '../utils/voiceLogic';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface UseVoiceInputOptions {
  lang: string;
  onTranscriptChange?: (transcript: string) => void;
  onFinalTranscript?: (transcript: string) => void;
}

export function useVoiceInput({
  lang,
  onTranscriptChange,
  onFinalTranscript,
}: UseVoiceInputOptions) {
  const [supported] = useState(() => Boolean(getSpeechRecognitionConstructor()));
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorType, setErrorType] = useState<VoiceErrorType | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onChangeRef = useRef(onTranscriptChange);
  const onFinalRef = useRef(onFinalTranscript);
  const finalCommittedRef = useRef('');
  const micPrimedRef = useRef(false);
  const startAttemptRef = useRef(0);

  useEffect(() => {
    onChangeRef.current = onTranscriptChange;
  }, [onTranscriptChange]);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const stopListening = useCallback(() => {
    startAttemptRef.current += 1;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  const clearError = useCallback(() => {
    setErrorType(null);
  }, []);

  const startListening = useCallback(async () => {
    setErrorType(null);
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setErrorType('unsupported');
      return;
    }

    stopListening();
    const attemptId = ++startAttemptRef.current;
    finalCommittedRef.current = '';
    setTranscript('');

    // Request microphone permission once via getUserMedia, then immediately stop tracks
    // before invoking SpeechRecognition (avoids Android/mobile Chrome audio-capture locks).
    if (
      !micPrimedRef.current &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
        micPrimedRef.current = true;
      } catch (err) {
        if (attemptId !== startAttemptRef.current) return;
        micPrimedRef.current = false;
        setListening(false);
        setErrorType(mapMediaErrorToVoiceType(err));
        return;
      }
    }

    if (attemptId !== startAttemptRef.current) return;

    try {
      const recognition = new Ctor();
      recognition.lang = getSpeechRecognitionLocale(lang);
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (attemptId !== startAttemptRef.current) return;
        setListening(true);
        setErrorType(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let committed = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result?.isFinal) {
            committed += `${text} `;
          } else {
            interim += text;
          }
        }
        const combined = `${committed}${interim}`.trim();
        setTranscript(combined);
        onChangeRef.current?.(combined);

        const cleanCommitted = committed.trim();
        if (cleanCommitted && cleanCommitted !== finalCommittedRef.current) {
          finalCommittedRef.current = cleanCommitted;
          onFinalRef.current?.(cleanCommitted);
        }
      };

      recognition.onerror = (event) => {
        const mapped = mapSpeechErrorToType(event?.error);
        if (mapped === 'permission-denied' || mapped === 'service-not-allowed') {
          micPrimedRef.current = false;
        }
        if (mapped !== 'aborted') {
          setErrorType(mapped);
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch (err) {
      setListening(false);
      const mapped = mapMediaErrorToVoiceType(err);
      setErrorType(mapped === 'permission-denied' ? 'permission-denied' : 'unsupported');
    }
  }, [lang, stopListening]);

  return {
    supported,
    listening,
    transcript,
    errorType,
    locale: getSpeechRecognitionLocale(lang),
    startListening,
    stopListening,
    clearError,
  };
}
