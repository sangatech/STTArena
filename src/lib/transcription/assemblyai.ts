import { readFile } from "node:fs/promises";
import { prepareAudioForStt } from "../audio/normalize";
import { getMaxKeyterms } from "../keyterms";
import { ASSEMBLYAI_UNIVERSAL_35_PRO } from "../providers";
import type { TranscriptionInput, TranscriptionResult, TranscriptionProvider } from "./types";

const ASSEMBLYAI_BASE_URL = "https://api.assemblyai.com";
const POLL_INTERVAL_MS = 3_000;
const POLL_TIMEOUT_MS = 900_000;
const KEYTERMS_MAX_CHARS = 2_048;

type AssemblyAIUtterance = {
  speaker?: string;
  text?: string;
};

type AssemblyAITranscript = {
  id?: string;
  status?: string;
  text?: string | null;
  error?: string;
  audio_duration?: number;
  utterances?: AssemblyAIUtterance[];
};

type AssemblyAIUpload = {
  upload_url?: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function speakerLabels(speakers: string[]): Record<string, string> {
  const labels: Record<string, string> = {};
  if (speakers[0]) labels[speakers[0]] = "Agent";
  if (speakers[1]) labels[speakers[1]] = "Caller";
  for (const speaker of speakers.slice(2)) {
    labels[speaker] = "Other";
  }
  return labels;
}

function formatDialogue(utterances: AssemblyAIUtterance[]): string {
  const speakers = [
    ...new Set(utterances.map((u) => u.speaker).filter((s): s is string => Boolean(s))),
  ];
  const labels = speakerLabels(speakers);
  const lines: string[] = [];

  for (const utterance of utterances) {
    const text = String(utterance.text ?? "").trim();
    if (!text) continue;
    const speaker = utterance.speaker ?? "Unknown";
    const label = labels[speaker] ?? `Speaker ${speaker}`;
    lines.push(`${label}: ${text}`);
  }

  return lines.join("\n\n");
}

function clipKeyterms(terms: string[]): string[] {
  const maxCount = getMaxKeyterms("assemblyai");
  const clipped: string[] = [];
  let used = 0;

  for (const term of terms.slice(0, maxCount)) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    if (used + trimmed.length > KEYTERMS_MAX_CHARS) break;
    clipped.push(trimmed);
    used += trimmed.length;
  }

  return clipped;
}

function resolveSpeechModel(model: string): string {
  if (model === ASSEMBLYAI_UNIVERSAL_35_PRO || model.toLowerCase().includes("universal-3")) {
    return ASSEMBLYAI_UNIVERSAL_35_PRO;
  }
  return model || ASSEMBLYAI_UNIVERSAL_35_PRO;
}

async function readErrorBody(response: Response): Promise<string> {
  const body = await response.text();
  return body.slice(0, 800);
}

async function assemblyaiFetchJson<T>(
  url: string,
  init: RequestInit,
  errorPrefix: string,
): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(`${errorPrefix} (${response.status}): ${await readErrorBody(response)}`);
  }
  return (await response.json()) as T;
}

async function uploadAudio(apiKey: string, audio: Buffer): Promise<string> {
  const payload = await assemblyaiFetchJson<AssemblyAIUpload>(
    `${ASSEMBLYAI_BASE_URL}/v2/upload`,
    { method: "POST", headers: { authorization: apiKey }, body: new Uint8Array(audio) },
    "AssemblyAI upload error",
  );
  if (!payload.upload_url) {
    throw new Error("AssemblyAI upload did not return upload_url");
  }
  return payload.upload_url;
}

async function pollTranscript(apiKey: string, transcriptId: string): Promise<AssemblyAITranscript> {
  const started = Date.now();

  while (true) {
    const result = await assemblyaiFetchJson<AssemblyAITranscript>(
      `${ASSEMBLYAI_BASE_URL}/v2/transcript/${transcriptId}`,
      { headers: { authorization: apiKey } },
      "AssemblyAI poll error",
    );

    if (result.status === "completed") return result;
    if (result.status === "error") {
      throw new Error(`AssemblyAI transcription failed: ${result.error ?? "unknown error"}`);
    }
    if (Date.now() - started > POLL_TIMEOUT_MS) {
      throw new Error("AssemblyAI transcription timed out");
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

function buildTranscriptRequest(
  audioUrl: string,
  input: TranscriptionInput,
): Record<string, unknown> {
  const speechModel = resolveSpeechModel(input.model);
  const keyterms = clipKeyterms(input.options.keyterms);
  const language = input.options.language.trim();

  const request: Record<string, unknown> = {
    audio_url: audioUrl,
    speech_models: [speechModel],
    punctuate: true,
    format_text: true,
  };

  if (language) {
    request.language_code = language;
  } else {
    request.language_detection = true;
  }

  if (input.options.speakerDiarization) {
    request.speaker_labels = true;
    request.speakers_expected = 2;
  }

  if (keyterms.length) {
    request.keyterms_prompt = keyterms;
  }

  return request;
}

export class AssemblyAITranscriptionProvider implements TranscriptionProvider {
  async transcribe(input: TranscriptionInput): Promise<TranscriptionResult> {
    const apiKey = process.env.ASSEMBLYAI_API_KEY;
    if (!apiKey) {
      throw new Error("ASSEMBLYAI_API_KEY is not configured");
    }

    const prepared = await prepareAudioForStt(
      input.filePath,
      input.filename,
      input.options.normalize,
    );

    try {
      const audio = await readFile(prepared.filePath);
      const audioUrl = await uploadAudio(apiKey, audio);
      const created = await assemblyaiFetchJson<AssemblyAITranscript>(
        `${ASSEMBLYAI_BASE_URL}/v2/transcript`,
        {
          method: "POST",
          headers: { authorization: apiKey, "Content-Type": "application/json" },
          body: JSON.stringify(buildTranscriptRequest(audioUrl, input)),
        },
        "AssemblyAI transcript error",
      );
      if (!created.id) {
        throw new Error("AssemblyAI did not return a transcript id");
      }

      const result = await pollTranscript(apiKey, created.id);
      const plain = String(result.text ?? "").trim();
      const text = input.options.speakerDiarization
        ? formatDialogue(result.utterances ?? []) || plain
        : plain;

      if (!text) {
        throw new Error("AssemblyAI returned an empty transcript");
      }

      const durationMs =
        typeof result.audio_duration === "number"
          ? Math.round(result.audio_duration * 1000)
          : null;

      return { text, durationMs };
    } finally {
      await prepared.cleanup?.();
    }
  }
}
