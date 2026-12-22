export interface SttResult {
  transcript: string;
  language: string;
  provider: string;
  confidence: number;
}

export interface SttInput {
  audioUrl?: string;
  audioBuffer?: Buffer;
  mimeType?: string;
  /** Used in mock/simulator mode to represent a spoken Hindi/Hinglish voice note. */
  mockTranscript?: string;
  languageHint?: "hi-IN" | "en-IN" | "hi";
}

export interface SttProvider {
  name: string;
  transcribe(input: SttInput): Promise<SttResult>;
}

/** Detect text corrupted into "???" or replacement characters by non-UTF-8 encoding. */
export function hasGarbledEncoding(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (trimmed.includes("\uFFFD")) return true;
  // Count question marks relative to meaningful non-space characters
  const nonSpace = trimmed.replace(/\s+/g, "");
  if (nonSpace.length < 3) return false;
  const qCount = (nonSpace.match(/\?/g) || []).length;
  // Normal Hindi/English questions usually have 1 trailing "?", not >=3 or >35% "?"
  return qCount >= 3 && qCount / nonSpace.length >= 0.35;
}

const mockSttProvider: SttProvider = {
  name: "mock",
  async transcribe(input) {
    const raw = (input.mockTranscript || "").normalize("NFC").trim();
    return {
      transcript: raw,
      language: input.languageHint || "hi-IN",
      provider: "mock",
      confidence: hasGarbledEncoding(raw) ? 0 : 0.96,
    };
  },
};

const sarvamSttProvider: SttProvider = {
  name: "sarvam",
  async transcribe(input) {
    const apiKey = process.env.STT_API_KEY;
    if (!apiKey || !input.audioBuffer) {
      return mockSttProvider.transcribe(input);
    }
    const form = new FormData();
    const bytes = new Uint8Array(input.audioBuffer);
    form.append("file", new Blob([bytes], { type: input.mimeType || "audio/ogg" }), "voice.ogg");
    form.append("language_code", input.languageHint || "hi-IN");
    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: form,
    });
    if (!res.ok) {
      throw new Error(`Sarvam STT failed with status ${res.status}`);
    }
    const data = (await res.json()) as { transcript?: string; language_code?: string };
    return {
      transcript: (data.transcript || "").normalize("NFC").trim(),
      language: data.language_code || "hi-IN",
      provider: "sarvam",
      confidence: 0.92,
    };
  },
};

const openaiSttProvider: SttProvider = {
  name: "openai",
  async transcribe(input) {
    const apiKey = process.env.STT_API_KEY || process.env.AI_API_KEY;
    if (!apiKey || !input.audioBuffer) {
      return mockSttProvider.transcribe(input);
    }
    const form = new FormData();
    const bytes = new Uint8Array(input.audioBuffer);
    form.append("file", new Blob([bytes], { type: input.mimeType || "audio/ogg" }), "voice.ogg");
    form.append("model", "whisper-1");
    form.append("language", "hi");
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!res.ok) {
      throw new Error(`OpenAI Whisper STT failed with status ${res.status}`);
    }
    const data = (await res.json()) as { text?: string };
    return {
      transcript: (data.text || "").normalize("NFC").trim(),
      language: "hi-IN",
      provider: "openai",
      confidence: 0.93,
    };
  },
};

export function getSttProvider(): SttProvider {
  const name = (process.env.STT_PROVIDER || "mock").toLowerCase();
  if (name === "sarvam") return sarvamSttProvider;
  if (name === "openai") return openaiSttProvider;
  return mockSttProvider;
}

export async function transcribeVoiceNote(input: SttInput): Promise<SttResult> {
  return getSttProvider().transcribe({
    ...input,
    languageHint: input.languageHint || "hi-IN",
  });
}
