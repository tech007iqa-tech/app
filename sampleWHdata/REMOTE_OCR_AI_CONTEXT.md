# Remote Local OCR Worker — AI Agent Context (`sampleWHdata`)

> **Purpose of this file:** Feed this document to the AI assistant on the dedicated OCR laptop (currently `192.168.3.66`) so you can build/upgrade a fast, accurate **local AI OCR engine** inside `sampleWHdata/` that plugs seamlessly into the main **IQA Metal Warehouse Systems** server (`192.168.3.159`).

---

## 1. System Topology (Hybrid Mode)

```text
[Warehouse User Browser]
        │
        ▼
[Main Server: http://192.168.3.159/app/orders/index.php?view=inbound]
  ├── Renders LOCAL mirror UI (../sampleWHdata/audit.html)
  ├── Saves edits & commits directly to Main Server SQLite (intake.db)
  ├── Transfers validated CSV straight into ?view=import_warehouse
  └── On image upload (process.php?action=extract):
        │  Server-to-server HTTP POST (multipart/form-data, 4s connect / 120s read timeout)
        ▼
[Remote AI Laptop: http://192.168.3.66/sampleWHdata/process.php?action=extract]
  ├── Runs LOCAL AI OCR model (e.g. Ollama Vision LLM / Python OCR service)
  └── Returns structured JSON rows + RawOCR + Confidence
        │
        ▼
[Main Server runs Normalizer.php → displays rows in Audit Terminal for human verification]
```

- **Fail-safe design:** If the remote AI laptop is turned off or gets a new DHCP IP, the Main Server automatically falls back to local OCR and displays an inline **`New IP:`** reconnect bar at the top of `?view=inbound`.
- **Standalone capability:** `sampleWHdata/` on the remote laptop runs standalone (no parent `/app/core/` required). `src/Config.php` automatically stores settings in local `sampleWHdata/config.json`, and `src/DbHandler.php` uses local `sample_data/intake.sqlite`.

---

## 2. Strict HTTP API Contract (DO NOT BREAK)

The Main Server (`orders/api/inbound_host.php` and `sampleWHdata/process.php`) depends on these exact endpoints and JSON shapes on the remote laptop:

### A. Health Check — `GET /sampleWHdata/process.php?action=ping`
Must stay fast (**< 500ms**, never invoke the AI model during ping) and return HTTP `200` with:
```json
{
  "success": true,
  "service": "sampleWHdata",
  "standalone": true,
  "has_key": true,
  "committed_count": 69,
  "server_time": "2026-12-18T21:55:02+00:00"
}
```
> **Important:** `"service": "sampleWHdata"` and `"success": true` are validated by the Main Server before marking the laptop as **Connected**.

### B. OCR Image Extraction — `POST /sampleWHdata/process.php?action=extract`
- **Request:** `multipart/form-data` with uploaded image in `$_FILES['images']` (`images[0]` from the Main Server's cURL proxy, or `images[]` from a browser form).
- **Timeout budget:** Main Server waits up to **120 seconds** for extraction (`CURLOPT_TIMEOUT => 120`). Aim for **3–20 seconds** per sheet.
- **Required Success Response (HTTP `200`, `Content-Type: application/json`):**
```json
{
  "success": true,
  "data": {
    "rows": [
      {
        "Date": "2026-12-18",
        "QTY": 6,
        "Item": "HP ProBook 640 G2 i5-6th",
        "Serial": "",
        "Location": "E-2",
        "Notes": "",
        "Confidence": 94
      }
    ],
    "RawOCR": "Optional raw model output / model name / timing log shown in Raw OCR Output Buffer",
    "AvgConfidence": 94
  }
}
```
- **Error Response (HTTP `4xx`/`5xx`, JSON):**
```json
{
  "success": false,
  "error": "Clear human-readable reason (e.g. Ollama not running on port 11434)"
}
```

### C. Committed History Sync — `GET /sampleWHdata/process.php?action=get_committed`
Returns `{ "success": true, "data": [ ... ] }` from `DbHandler::fetchAll()` so the Main Server's **↻ Sync** button can pull any rows saved directly on the laptop.

### D. Standalone CORS
Keep the standalone LAN CORS headers and `OPTIONS` (`204`) handler at the top of `process.php`.

---

## 3. Domain Rules: Handwritten Warehouse Intake Sheets

The source images are **photos or scans of handwritten paper warehouse intake forms** (see `sampleWHdata/intake.pdf` for the exact printed blank table layout and `sampleWHdata/sample_data/first.jpg`–`fourth.jpg` for real handwritten examples!).

### Table Columns to Extract (6 Fields + `Confidence`)
| Field | Format & Rules |
| :--- | :--- |
| **`Date`** | `YYYY-MM-DD`. Often written **once** at the top of a section — propagate downward to every row in that section until a new date appears (e.g. `6/19` → `2026-06-19`, using current year if omitted). |
| **`QTY`** | Positive integer (e.g. `1`, `6`, `46`). Default `1` only if clearly a single unit and blank. |
| **`Item`** | Hardware brand + model + series + optional RAM/SSD + CPU/Gen (e.g. `HP ProBook 640 G3 i5-7th`, `Dell Latitude 5420 16/256 i5-11th`, `Panasonic Toughbook CF-33`). |
| **`Serial`** | Whatever is written in the Serial column. **Crucial:** Warehouse staff sometimes write CPU specs (`i5-8th`, `6th-7th`) or model numbers (`CF-33`, `5410`) in the Serial column — extract it truthfully into `Serial` (never drop it; `Normalizer.php` automatically merges CPU/model tokens into `Item`). Leave `""` only if physically blank. |
| **`Location`** | Warehouse shelf/zone code: either simple `Letter-Number` (`E-9`, `C-1`, `B-2`) or Zone+Level (`G2-L3`, `G1-L1` — **no dash inside the zone prefix `G2`**). **Propagation rules:** (1) If blank, carry down the previous row's location. (2) If a relative level suffix like `-L4` or `L4` is written below `G2-L3`, combine as `G2-L4`. |
| **`Notes`** | Any handwritten remarks (e.g. `no battery`, `cracked`, `tested`, `pallet 2`, `A2337`). Empty string `""` if blank. |
| **`Confidence`** | Integer `0–100` representing extraction confidence for the row (helps warehouse auditors spot shaky rows quickly). |

### Warehouse Shorthand & Handwriting Normalization Rules
Your OCR prompt/post-processor should handle these real-world warehouse patterns (note: `src/Normalizer.php` ALSO runs after `OcrEngine::extract()` on both the laptop and Main Server):
1. **Common Abbreviations:**
   - `PB` → `ProBook` (`HP ProBook`)
   - `EB` → `EliteBook` (`HP EliteBook`)
   - `TP` → `ThinkPad` (`Lenovo ThinkPad`)
   - `PD` → `ProDesk` (`HP ProDesk`)
   - `Lat` → `Latitude` (`Dell Latitude`)
   - `Prec` → `Precision` (`Dell Precision`)
   - `TB` / `CF-xx` / `FZ-xx` → `Panasonic Toughbook`
   - `A140` / `V110` / `B300` / `F110` → `Getac`
2. **Handwritten CPU Misreadings:**
   - `15-8th`, `15 8th`, `15-8` → `i5-8th`
   - `17-6th`, `17 6` → `i7-6th`
   - `i5 11` → `i5-11th`
   - Preserve generation ranges like `6th-7th` or standalone `8th` whenever written.
3. **Slash Specs:** Remove spaces around slashes (`8 / 256` → `8/256`, `16 / 512` → `16/512`).
4. **Downward Brand/Model Propagation:** If a row only says `3380 6th-7th` right below `Dell Latitude 3380 6th`, prepend `Dell Latitude` → `Dell Latitude 3380 6th-7th`.
5. **Do NOT hallucinate rows:** Never invent rows or specs that are not physically written on the sheet. Return an empty `[]` if no rows are legible.

---

## 4. Recommended Local OCR Architecture Options

Replace or extend `sampleWHdata/src/OcrEngine.php` on the remote laptop using whichever local stack fits its GPU/RAM best:

### Option A: Local Vision LLM via Ollama (Simplest — Pure PHP cURL, Zero Extra Server)
- Run **Ollama** locally on the laptop (`http://127.0.0.1:11434`).
- Strong local models for handwritten tables:
  - **Best accuracy (8GB+ VRAM / 16GB RAM):** `qwen2.5vl:7b` (excellent at dense handwritten tables & JSON) or `llama3.2-vision:11b`
  - **Faster / lower RAM (4–6GB VRAM):** `qwen2.5vl:3b` or `minicpm-v`
- Call `POST http://127.0.0.1:11434/api/chat` from `OcrEngine.php`:
  - Base64-encode the preprocessed image in `messages[0].images`.
  - Pass `stream: false`, `options: { temperature: 0.0 }` (deterministic!), and a strict JSON schema in `format` (Ollama structured outputs!) so the model ALWAYS emits valid `{"rows": [...]}` JSON.
- Tip: Add `"ocr_provider": "ollama"`, `"ollama_url": "http://127.0.0.1:11434"`, and `"ollama_model": "qwen2.5vl:7b"` to `sampleWHdata/config.json` (with Gemini as optional fallback).

### Option B: Local Python OCR Microservice (Best Image Preprocessing + Hybrid Pipeline)
If you want maximum accuracy on rotated, shadowed, or phone-camera intake photos, build a small local Python service (e.g. `ocr_worker/server.py` on `http://127.0.0.1:5055/extract`) called by `OcrEngine.php`:
1. **Image Preprocessing (Pillow / OpenCV):**
   - Auto-apply EXIF rotation (`ImageOps.exif_transpose`).
   - Deskew / perspective-correct the paper sheet if tilted.
   - Normalize lighting / remove shadows (CLAHE / gentle contrast boost — avoid harsh binary thresholding that breaks cursive ink!).
   - Resize longest edge to `1600–2048px` (sweet spot for VLM handwriting clarity vs inference speed).
2. **Extraction Engine:**
   - Send preprocessed image (or horizontal table-band crops for 30+ row sheets to prevent LLM row-skipping!) to local Vision LLM (Ollama / llama.cpp / vLLM) or PaddleOCR + local LLM cleanup pass.
3. **Validation & Retry:**
   - Parse strict JSON; validate every row has `Date`, `QTY`, `Item`, `Serial`, `Location`, `Notes`, `Confidence`.
   - Retry once with a repair prompt if JSON parsing fails.
   - Return exact `{ "rows": [...], "rawOCR": "..." }` to `OcrEngine.php`.

> **Pro tip for long sheets (25–40 handwritten rows):** Vision models occasionally skip or merge lines on very tall sheets. Splitting a full-page image into **2–3 overlapping horizontal strips** (preserving the column header at the top of each strip) and deduplicating boundary rows dramatically boosts recall on dense warehouse sheets!

---

## 5. Ground-Truth Test Assets Already in `sampleWHdata/`

Use these existing files on the remote laptop to benchmark your local OCR engine before deploying live:
- `sampleWHdata/intake.pdf` — Blank printed intake form template (exact column layout).
- `sampleWHdata/sample_data/first.jpg`, `second.jpg`, `third.jpg`, `fourth.jpg` — Real handwritten intake sheets!
  - **Note:** Currently `src/OcrEngine.php` lines 85–269 contain hardcoded mock responses for `first.jpg`–`fourth.jpg` (matching filename + file size). Those hardcoded arrays are actually **ground-truth expected outputs** you can use to score your new local AI model's accuracy (disable or bypass the mock shortcut when benchmarking!).

### Quick Verification Commands (PowerShell / curl)
1. **Verify Health Ping:**
   ```powershell
   Invoke-RestMethod "http://192.168.3.66/sampleWHdata/process.php?action=ping"
   ```
2. **Test Extraction Directly Against Remote Laptop:**
   ```powershell
   curl.exe -X POST "http://192.168.3.66/sampleWHdata/process.php?action=extract" -F "images[0]=@C:\xampp\htdocs\sampleWHdata\sample_data\first.jpg"
   ```
3. **Verify End-to-End from Main Server:**
   - Open `http://192.168.3.159/app/orders/index.php?view=inbound`
   - Confirm top-bar status pill shows **`Local Mirror + AI: 192.168.3.66`**
   - Drop an intake image → confirm **Raw OCR Output Buffer** begins with **`[Remote AI @ 192.168.3.66]`** and rows populate cleanly in the local audit table!

---

## 6. Hard Constraints & Guardrails
- **PHP 8.0+ compatibility** in `sampleWHdata/*.php` (XAMPP runs PHP 8.0.30 — avoid PHP 8.1+-only syntax like `readonly`, `enum`, `array_is_list()`).
- **Never return raw API keys or local filesystem paths** in `process.php` JSON responses.
- **Keep `process.php?action=ping` lightweight** (no model inference on ping).
- **Keep `Normalizer.php` intact** unless extending it — both the laptop and Main Server normalize rows with the same rules so edits match cleanly.
- **No silent errors:** Always return `{ "success": false, "error": "..." }` with an appropriate HTTP 4xx/5xx code if the local AI backend (Ollama / Python worker) is down or errors out, so the Main Server displays a clear diagnostic message.
