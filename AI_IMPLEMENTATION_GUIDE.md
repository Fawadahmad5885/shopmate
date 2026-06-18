# ShopMate AI Implementation Guide (Lightweight Setup)

This guide is for your current folder layout:

- `shopmatedashboard/` -> admin dashboard + Prisma migrations
- `shopmate/` -> mobile app (Expo) for end users

Goal: add voice + receipt AI with lightweight models and easy local rollout.

## 1) Recommended architecture

Use a hybrid approach:

- **Mobile app** handles capture/upload and shows status.
- **AI worker service** handles OCR/ASR + parsing and writes DB rows.
- **Supabase** stores files and processing state.

Do not run heavy models inside the Expo app directly for production workflows.

## 2) Keep one canonical DB model

Use these existing tables:

- `parsed_uploads` for job tracking (`queued`, `processing`, `completed`, `failed`)
- `finance_records` for final structured entries
- `user_activity` for audit events

The app should:

1. Upload file to storage bucket.
2. Insert one `parsed_uploads` row with `parse_status = queued`.
3. Poll or subscribe for status changes.
4. Read resulting `finance_records` row when completed.

## 3) Lightweight model choices

Use these first:

- **Voice to text**: `whisper.cpp` with `tiny` or `base` model
- **Receipt OCR**: PaddleOCR (or Tesseract fallback)
- **Field extraction**: rule-based parser first, optional tiny local LLM later

Optional small LLMs (if needed):

- Qwen2.5 0.5B Instruct
- Llama 3.2 1B Instruct

**Voice structuring:** The dashboard uses a small Ollama model (default `llama3.2:1b`) with **in-context examples** (few-shot) in `shopmatedashboard/lib/ollama.ts`, low default **`OLLAMA_TEMPERATURE`** (0.15, overridable via env), and **post-repair** in `shopmatedashboard/lib/voiceTranscriptRepair.ts` (e.g. align totals to the rupee amount spoken, fix kg/gram confusion). This is **not** weight training: you improve behavior by **adding examples to the system prompt** and heuristics, or by **switching to a larger base model** (`llama3.2:3b` / 8B via `OLLAMA_MODEL`). **Fine-tuning** a model on your own receipts is a separate (GPU, dataset, MLOps) project; this repo does not run that pipeline. Prefer **clear prompts + heuristics** over a huge model for cost and latency.

Start without LLM. Add LLM only for edge cases after baseline works.

## 4) Add an AI worker in the same root folder

Create a new folder:

- `d:/shopmate-dashboard/ai-worker/`

Worker responsibilities:

- Pull queued jobs from `parsed_uploads`
- Download file from Supabase Storage
- Run OCR/ASR
- Parse to strict JSON
- Insert `finance_records` row
- Update `parsed_uploads` (`completed`/`failed`)

## 5) Minimal parsing contract

Standard output your worker should generate:

```json
{
  "record_type": "expense",
  "amount": 320.5,
  "category": "Groceries",
  "source": "receipt_image",
  "happened_at": "2026-04-25T10:30:00.000Z",
  "note": "Weekly vegetables purchase",
  "confidence": 0.91
}
```

Mapping rules:

- If confidence is high: write directly to `finance_records`.
- If low confidence: set upload status to `failed` or keep `completed` with review note and require user confirmation in app.

## 6) App integration steps (`shopmate/`)

1. On voice/image submit:
   - Upload to bucket (`voice-inputs` or `receipt-images`)
   - Insert `parsed_uploads` with `upload_type`, `file_path`, `user_id`
2. Show "processing" UI.
3. Poll `parsed_uploads` by `id` every 2-3s (or use realtime).
4. On completion:
   - Fetch related `finance_records` data
   - Show review/confirmation UI

## 7) Admin integration (`shopmatedashboard/`)

Add cards/filters using existing tables:

- parse success/failure counts from `parsed_uploads`
- parse latency from `created_at` to `updated_at`
- failure reasons from `failure_reason`

This keeps both app and dashboard on the same data model.

## 8) Security checklist

- Keep service role key only in worker/server.
- Mobile app uses anon key + RLS.
- Ensure RLS exists for:
  - `profiles`
  - `shop_profiles`
  - `finance_records`
  - `parsed_uploads` (when app needs read/insert)

## 9) Practical rollout plan

Phase 1 (fastest):

- Implement worker with whisper.cpp + PaddleOCR + rule parser.
- Support only `expense` extraction from receipts initially.

Phase 2:

- Add voice parsing for both expense/revenue.
- Add confidence-based review screen.

Phase 3:

- Add tiny LLM correction step for noisy OCR/ASR.
- Track model metadata in `parsed_uploads` (`model_name`, `model_version`).

## 10) Local dev checklist

1. Run SQL/RLS setup in Supabase.
2. Run Prisma migration from `shopmatedashboard/`.
3. Start dashboard and app.
4. Start AI worker process.
5. Test:
   - signup as `personal`
   - signup as `shopkeeper`
   - login after confirmation
   - upload image/voice and verify status path

---

If you want, next step I can scaffold the `ai-worker/` folder with a starter Node service and job loop that reads `parsed_uploads` and writes `finance_records`.
