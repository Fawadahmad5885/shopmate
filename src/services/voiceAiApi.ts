import { API_BASE_URL } from "@/src/config/api";
import { Platform } from "react-native";

export type VoiceAiItem = {
  name: string;
  quantity: number;
  price: number;
};

export type VoiceAiStructuredResult = {
  items: VoiceAiItem[];
  total: number;
  categoryHint: string;
  confidence: number;
};

type TranscribeResponse = {
  transcript?: string;
  error?: string;
  detail?: string;
};

type StructureResponse = VoiceAiStructuredResult & {
  error?: string;
  detail?: string;
};

export async function transcribeVoiceAudio(audioUri: string) {
  const form = new FormData();
  const fileName = audioUri.split("/").pop() || "voice.m4a";
  const extension = fileName.split(".").pop()?.toLowerCase();
  const mimeType = extension === "wav" ? "audio/wav" : "audio/m4a";

  if (Platform.OS === "web") {
    // Browser FormData only accepts real Blob/File; the RN { uri, name, type }
    // object is a native construct and is not sent as binary on web.
    const recordingRes = await fetch(audioUri);
    if (!recordingRes.ok) {
      throw new Error(
        `Could not read recording for upload (${recordingRes.status})`
      );
    }
    const blob = await recordingRes.blob();
    const type = blob.type || mimeType;
    if (typeof File !== "undefined") {
      form.append("file", new File([blob], fileName, { type }));
    } else {
      form.append("file", blob, fileName);
    }
  } else {
    form.append("file", {
      uri: audioUri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);
  }

  const res = await fetch(`${API_BASE_URL}/voice/transcribe`, {
    method: "POST",
    body: form,
  });

  let body: TranscribeResponse | null = null;
  try {
    body = (await res.json()) as TranscribeResponse;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      body?.detail || body?.error || `Transcription failed (${res.status})`;
    throw new Error(message);
  }

  if (!body?.transcript || !body.transcript.trim()) {
    throw new Error("Transcription returned an empty transcript");
  }

  return body.transcript.trim();
}

export async function structureVoiceTranscript(transcript: string) {
  const res = await fetch(`${API_BASE_URL}/voice/structure`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ transcript }),
  });

  let body: StructureResponse | null = null;
  try {
    body = (await res.json()) as StructureResponse;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      body?.detail || body?.error || `Structuring failed (${res.status})`;
    throw new Error(message);
  }

  if (!body || !Array.isArray(body.items)) {
    throw new Error("Structuring response is invalid");
  }

  return {
    items: body.items,
    total: body.total,
    categoryHint: body.categoryHint,
    confidence: body.confidence,
  } as VoiceAiStructuredResult;
}
