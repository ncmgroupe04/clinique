"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Dictée vocale partagée par les modules Ordonnances et Examens.
 * Même comportement dans les deux écrans : bouton Dicter / Arrêter, texte
 * provisoire affiché, erreurs explicites, et relance automatique après une
 * pause (Chrome coupe l'écoute au bout de quelques secondes de silence).
 */

type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; length: number; 0: SpeechAlternative };
type SpeechEvent = {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
};
type SpeechErrorEvent = { error: string };

type RecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
};

type RecognitionConstructor = new () => RecognitionLike;

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useDictation(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [micError, setMicError] = useState("");
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const activeRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  const clearRestart = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    clearRestart();
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
    setInterim("");
  }, [clearRestart]);

  const start = useCallback(() => {
    const Ctor = getRecognitionConstructor();
    if (!Ctor) {
      setMicError("La dictée vocale n'est pas disponible dans ce navigateur. Utilisez Chrome ou Edge.");
      return;
    }
    setMicError("");
    const recognition = new Ctor();
    recognition.lang = "fr-FR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) onFinalRef.current(transcript);
        else pending += transcript;
      }
      setInterim(pending);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        activeRef.current = false;
        setMicError("Micro refusé. Autorisez le microphone dans le navigateur puis réessayez.");
      } else if (event.error === "audio-capture") {
        activeRef.current = false;
        setMicError("Aucun microphone détecté.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setMicError("Dictée interrompue. Réessayez.");
      }
    };
    recognition.onend = () => {
      // Pause détectée : Chrome arrête l'écoute après quelques secondes de
      // silence. On relance avec un court délai, sinon Chrome refuse un
      // start() immédiat dans onend et la dictée s'arrête sans prévenir.
      if (activeRef.current) {
        clearRestart();
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (!activeRef.current) return;
          try {
            recognition.start();
            setListening(true);
          } catch {
            activeRef.current = false;
            setListening(false);
            setMicError("Dictée interrompue. Réessayez.");
          }
        }, 250);
        return;
      }
      setListening(false);
      setInterim("");
    };
    recognitionRef.current = recognition;
    activeRef.current = true;
    clearRestart();
    try {
      recognition.start();
      setListening(true);
    } catch {
      activeRef.current = false;
      setMicError("Impossible de démarrer le microphone.");
    }
  }, [clearRestart]);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      try {
        recognitionRef.current?.abort();
      } catch {
        /* ignore */
      }
    };
  }, []);

  return { listening, interim, micError, toggle, stop, setMicError };
}
