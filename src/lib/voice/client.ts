/**
 * Pluggable Hindi (hi-IN) browser voice layer.
 * Default provider uses the free Web Speech API (SpeechRecognition + speechSynthesis).
 * Swap providers later via `setVoiceAdapters(...)` without changing UI code.
 */

export interface VoiceSttAdapter {
  name: string;
  isSupported(): boolean;
  startListening(options: {
    lang?: string;
    onResult: (transcript: string) => void;
    onError?: (error: string) => void;
    onEnd?: () => void;
  }): () => void;
}

export interface VoiceTtsAdapter {
  name: string;
  isSupported(): boolean;
  speak(text: string, options?: { lang?: string; rate?: number; onEnd?: () => void }): void;
  stop(): void;
}

type BrowserSpeechRecognition = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error?: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): BrowserSpeechRecognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognition;
    webkitSpeechRecognition?: BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const browserWebSpeechStt: VoiceSttAdapter = {
  name: "web-speech-api",
  isSupported() {
    return getSpeechRecognitionCtor() !== null;
  },
  startListening({ lang = "hi-IN", onResult, onError, onEnd }) {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError?.("इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है — कृपया लिखकर भेजें।");
      onEnd?.();
      return () => {};
    }
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.normalize("NFC").trim();
      if (transcript) onResult(transcript);
    };
    rec.onerror = (event) => {
      onError?.(event.error || "mic_error");
    };
    rec.onend = () => {
      onEnd?.();
    };
    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore if already stopped
      }
    };
  },
};

export const browserWebSpeechTts: VoiceTtsAdapter = {
  name: "web-speech-synthesis",
  isSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  },
  speak(text, options) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      options?.onEnd?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options?.lang || "hi-IN";
      utterance.rate = options?.rate ?? 0.96;

      // Prefer a Hindi voice when installed on Android/desktop
      const voices = window.speechSynthesis.getVoices();
      const hiVoice =
        voices.find((v) => v.lang.toLowerCase() === "hi-in") ||
        voices.find((v) => v.lang.toLowerCase().startsWith("hi"));
      if (hiVoice) utterance.voice = hiVoice;

      utterance.onend = () => options?.onEnd?.();
      utterance.onerror = () => options?.onEnd?.();
      window.speechSynthesis.speak(utterance);
    } catch {
      options?.onEnd?.();
    }
  },
  stop() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  },
};

let activeStt: VoiceSttAdapter = browserWebSpeechStt;
let activeTts: VoiceTtsAdapter = browserWebSpeechTts;

export function getVoiceStt(): VoiceSttAdapter {
  return activeStt;
}

export function getVoiceTts(): VoiceTtsAdapter {
  return activeTts;
}

/** Swap voice providers later (e.g. Sarvam, Whisper, Azure) without editing UI components. */
export function setVoiceAdapters(adapters: {
  stt?: VoiceSttAdapter;
  tts?: VoiceTtsAdapter;
}) {
  if (adapters.stt) activeStt = adapters.stt;
  if (adapters.tts) activeTts = adapters.tts;
}
