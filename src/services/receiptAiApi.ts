import { API_BASE_URL } from "@/src/config/api";
import { prepareReceiptImageForUpload } from "@/src/lib/prepareReceiptImage";
import { Platform } from "react-native";
import type { VoiceAiStructuredResult } from "@/src/services/voiceAiApi";

type OcrResponse = { ocrText?: string; error?: string; detail?: string };
type StructResponse = VoiceAiStructuredResult & { error?: string; detail?: string };
type ScanResponse = VoiceAiStructuredResult & {
  ocrText?: string;
  error?: string;
  detail?: string;
};

async function buildMultipartFileForm(preparedUri: string): Promise<FormData> {
  if (Platform.OS === "web") {
    const fileName = preparedUri.split("/").pop() || "receipt.jpg";
    const res = await fetch(preparedUri);
    if (!res.ok) {
      throw new Error(`Could not read image (${res.status})`);
    }
    const blob = await res.blob();
    const type = blob.type || "image/jpeg";
    const form = new FormData();
    if (typeof File !== "undefined") {
      form.append("file", new File([blob], fileName, { type }));
    } else {
      form.append("file", blob, fileName);
    }
    return form;
  }

  const form = new FormData();
  form.append("file", {
    uri: preparedUri,
    name: "receipt.jpg",
    type: "image/jpeg",
  } as unknown as Blob);
  return form;
}

/** Step 1: image → raw OCR text (fast after first warm-up; first server run may download models). */
export async function requestReceiptOcr(
  imageUri: string
): Promise<{ ocrText: string }> {
  const preparedUri = await prepareReceiptImageForUpload(imageUri);
  const form = await buildMultipartFileForm(preparedUri);

  const res = await fetch(`${API_BASE_URL}/receipt/ocr`, {
    method: "POST",
    body: form,
  });

  let body: OcrResponse | null = null;
  try {
    body = (await res.json()) as OcrResponse;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      body?.detail || body?.error || `OCR failed (${res.status})`;
    throw new Error(message);
  }

  if (!body?.ocrText || typeof body.ocrText !== "string") {
    throw new Error("OCR response is invalid");
  }

  return { ocrText: body.ocrText };
}

/** Step 2: OCR text → line items (Ollama). */
export async function requestReceiptStructure(
  ocrText: string
): Promise<VoiceAiStructuredResult> {
  const res = await fetch(`${API_BASE_URL}/receipt/structure`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ocrText }),
  });

  let body: StructResponse | null = null;
  try {
    body = (await res.json()) as StructResponse;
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
  };
}

/**
 * Resized image → server OCR (Tesseract) + Llama structuring, with two internal requests
 * so the UI can show "Reading text" / "Filling line items" separately.
 */
export async function scanReceiptImage(
  imageUri: string
): Promise<VoiceAiStructuredResult & { ocrText: string }> {
  const { ocrText } = await requestReceiptOcr(imageUri);
  const structured = await requestReceiptStructure(ocrText);
  return { ocrText, ...structured };
}

/** Single POST to `/receipt/scan` (OCR+LLM in one round trip). */
export async function scanReceiptImageSingleRequest(
  imageUri: string
): Promise<VoiceAiStructuredResult & { ocrText: string }> {
  const preparedUri = await prepareReceiptImageForUpload(imageUri);
  const form = await buildMultipartFileForm(preparedUri);

  const res = await fetch(`${API_BASE_URL}/receipt/scan`, {
    method: "POST",
    body: form,
  });

  let body: ScanResponse | null = null;
  try {
    body = (await res.json()) as ScanResponse;
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      body?.detail || body?.error || `Receipt scan failed (${res.status})`;
    throw new Error(message);
  }

  if (!body || !Array.isArray(body.items) || typeof body.ocrText !== "string") {
    throw new Error("Receipt scan response is invalid");
  }

  return {
    ocrText: body.ocrText,
    items: body.items,
    total: body.total,
    categoryHint: body.categoryHint,
    confidence: body.confidence,
  };
}
