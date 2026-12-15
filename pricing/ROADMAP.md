# Build Roadmap: Standalone B2B Electronics Pricing App (`/pricing`)

> **How We Will Build This:** Phase-by-phase. After each phase, you will have something real to open and test yourself in **XAMPP**, **Chrome**, or **Microsoft Edge** before moving to the next phase.  
> **Architecture:** Standalone inside `/pricing` now (Vanilla PHP 8.1+, SQLite3 WAL, Vanilla ES6 JS, Vanilla CSS3, zero build tools), cleanly structured to plug into `/app` as Module #6 (`Pricing`) later.

---

## Agent Handoff & Current State (Start Here!)

- **Last Completed Work:** All code for **Phases 1 through 5** is **BUILT and automated-tested** — including the standalone PHP/SQLite app (`pricing/b2b-pricing-app/`) and **both** Manifest V3 browser extensions (`pricing/chrome-extension/` and `pricing/edge-extension/`, both `v1.1.0`).
- **What the User Has Verified So Far:**
  - **Phases 1, 2, and 3** (`settings.php`, `index.php` spreadsheet grid + copy outputs, Paste Bar, autocomplete, and `research.php`) are built and verified locally on XAMPP.
  - **Phases 4 and 5** (Chrome Extension + Edge Extension: eBay Seller Hub scraper, Copy JSON/TSV, Sold+Active tab cache merge, `⚙` XAMPP URL settings, and `Send to XAMPP` background service worker) are **built and awaiting live warehouse testing on eBay Seller Hub**.
- **Important Parity Note:** Keep `pricing/chrome-extension/` and `pricing/edge-extension/` in sync whenever updating scraper selectors (`scripts/content-ebay-research.js`), popup logic (`popup/popup.js`), or background sync (`scripts/background.js`).
- **Next Steps for Work Agent:**
  1. **Support Live Warehouse Testing (Phases 4–5):** Help the user load/reload `pricing/chrome-extension` (Chrome) or `pricing/edge-extension` (Edge), configure the local XAMPP URL via the `⚙` icon if the `htdocs` path differs on the work PC, and test live on `https://www.ebay.com/sh/research`.
  2. **Tune Scraper & UX from Real-World Feedback:** If eBay's live DOM uses slightly different KPI labels or layouts, update `extractMetricNearLabel()` in *both* extensions' `scripts/content-ebay-research.js`. Apply any formula/UI polish requested after live warehouse use.
  3. **Promote to Phase 6 (When User Gives the Green Light):** Check off Phase 5 below and integrate `b2b-pricing-app/` into `/app/pricing/` as Module #6 of Warehouse Systems (following `app/GEMINI.md`).

---

## Quick Overview of Phases

| Phase | What You Get to Test Yourself | Status |
| :--- | :--- | :---: |
| **Phase 1** | **Settings Page + Live Formula Sandbox** (XAMPP auto-creates SQLite DB, edit rules & test math live) | `[x]` Verified |
| **Phase 2** | **Compact Desktop Spreadsheet Pricing Grid + Copy Outputs** (keyboard entry, multi-row volume tiers, Math Trace, Copy for Excel/Email) | `[x]` Verified |
| **Phase 3** | **Mechanical Paste Bar + Saved Research Table** (paste extension JSON/TSV into grid, autocomplete saved models, edit/delete baselines) | `[x]` Verified |
| **Phase 4** | **Chrome + Edge Extensions — Scrape & Copy** (load unpacked in Chrome/Edge, scrape eBay Seller Hub Research, 1-click Copy JSON/TSV) | `[~]` Built (Live Test Next) |
| **Phase 5** | **Optional 1-Click Send to XAMPP + Polish** (MV3 `background.js` direct push to SQLite + `⚙` URL settings in both Chrome & Edge) | `[~]` Built (Live Test Next) |
| **Phase 6** | *(Future)* **Integrate into Warehouse Systems (`/app`)** as Module #6 (`Pricing`) | `[ ]` Not Started |

---

## Core Design Rules (Applies to Every Phase)
- **Mechanical First:** Everything works cleanly via transparent copy/paste first; direct extension-to-XAMPP push is optional.
- **Super Simple Data Model:** Only **2 SQLite tables** (`pricing_rules` and `market_research`). No saved quote history, CRM, or login screen in v1.
- **Zero Hardcoded Math:** Every multiplier, deduction, adder, STR threshold, volume tier, price floor, and formula order lives in `pricing_rules` so you can tune numbers from real-world deals.
- **Portable & Clean:** `__DIR__` relative paths, 100% PDO prepared statements, SQLite `WAL` + `busy_timeout = 5000` + `synchronous = NORMAL` + `foreign_keys = ON`, and strict separation (`src/Repositories`, `src/Services`, `public/api`, `views`).

---

## Target Directory Structure

```text
pricing/
├── ROADMAP.md
├── chrome-extension/                   # Built in Phases 4–5 (Chrome MV3)
│   ├── manifest.json
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── scripts/
│   │   ├── content-ebay-research.js
│   │   └── background.js
│   ├── utils/
│   │   └── storage.js
│   └── icons/
│       └── icon-128.png
│
├── edge-extension/                     # Built in Phases 4–5 (Microsoft Edge MV3)
│   ├── manifest.json
│   ├── README.md
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── scripts/
│   │   ├── content-ebay-research.js
│   │   └── background.js
│   ├── utils/
│   │   └── storage.js
│   └── icons/
│       ├── icon-16.png
│       ├── icon-48.png
│       └── icon-128.png
│
└── b2b-pricing-app/                    # Built in Phases 1–3 (XAMPP root: /public)
    ├── config/
    │   └── app.php
    ├── database/
    │   ├── pricing.db                  # Auto-created & seeded on first page load
    │   ├── migrations/
    │   │   └── 001_initial_schema.sql
    │   └── seeds/
    │       └── default_rules.sql
    ├── public/
    │   ├── index.php                   # Phase 2: Compact Spreadsheet Pricing Grid
    │   ├── settings.php                # Phase 1: Rules Manager + Live Formula Sandbox
    │   ├── research.php                # Phase 3: Saved Market Research Table
    │   ├── api/
    │   │   ├── rules.php               # Phase 1
    │   │   ├── calculate-quote.php     # Phase 1
    │   │   ├── ingest-research.php     # Phase 3
    │   │   └── models.php              # Phase 3
    │   └── assets/
    │       ├── css/app.css
    │       └── js/
    │           ├── api-client.js
    │           ├── settings.js         # Phase 1
    │           ├── quote-grid.js       # Phase 2
    │           └── clipboard.js        # Phase 2
    ├── src/
    │   ├── Database/Connection.php     # Phase 1
    │   ├── Repositories/
    │   │   ├── PricingRuleRepository.php      # Phase 1
    │   │   └── MarketResearchRepository.php   # Phase 3
    │   └── Services/
    │       ├── PricingEngine.php       # Phase 1
    │       └── ResearchParser.php      # Phase 3
    └── views/
        ├── layouts/main.php
        └── partials/
            ├── paste-bar.php           # Phase 3
            ├── quote-grid.php          # Phase 2
            └── summary-bar.php         # Phase 2
```

---

## Phase 1: Database Core, Pricing Engine & Live Settings Sandbox

**Goal:** Get SQLite running automatically on XAMPP, wire up the full pricing math engine, and give you a working **Settings Page with a Live Formula Sandbox** so you can verify and tune every number right away.

### What Gets Built
- **Database Auto-Bootstrap:**
  - `config/app.php`
  - `database/migrations/001_initial_schema.sql` (`market_research` + `pricing_rules` tables)
  - `database/seeds/default_rules.sql` (all 20 default rules — see Reference Table below)
  - `src/Database/Connection.php` (PDO SQLite with WAL pragmas; auto-creates `pricing.db` and seeds defaults on first visit)
  - `src/Repositories/PricingRuleRepository.php`
- **Deterministic Pricing Engine:**
  - `src/Services/PricingEngine.php` (handles order-wide volume tiers, wholesale multiplier, untested/RAM/SSD deductions with toggleable calculation order, screen/GPU/features, STR slow-mover discount, Standard vs. Toughbook floors, and returns a step-by-step **Math Trace** for every calculation)
- **API Endpoints:**
  - `public/api/rules.php` (`GET` all rules, `POST` save changes, `POST ?action=reset` restore defaults)
  - `public/api/calculate-quote.php` (`POST` calculate suggested price + breakdown trace)
- **UI:**
  - `views/layouts/main.php` + `public/assets/css/app.css` (compact desktop layout + top navigation)
  - `public/settings.php` + `public/assets/js/settings.js`:
    - Compact editable rules table grouped by category (`Base`, `Condition`, `Hardware`, `Screen`, `Features`, `Velocity`, `Volume`, `Floors`, `Formula Order`) with on/off toggles, **Save Changes**, and **Reset to Defaults**.
    - Side-by-side **Live Formula Sandbox**: type a sample retail price, qty, and check boxes (`Untested`, `No RAM`, `No SSD`, `GPU`, `Screen`, `Features`, `STR %`, `Barebones`) to see the suggested unit price and exact step-by-step math trace update immediately.

### How You Test Phase 1 Yourself
1. Start Apache in **XAMPP** and open `http://localhost/.../pricing/b2b-pricing-app/public/settings.php`.
2. Confirm the page loads with **no setup commands needed** and `database/pricing.db` is created automatically.
3. In the **Live Formula Sandbox**, enter:
   - Retail Avg Sold = `$200`, Qty = `10`, Checked: `Untested`, `No RAM`, `No SSD`, Screen = `Medium`.
   - Verify the step-by-step breakdown shows: `$200 × 0.80 = $160` -> `× 0.75 = $120` -> `- $15 RAM = $105` -> `- $15 SSD = $90.00`.
4. Change `Qty` to `100` -> verify the `100+ Volume Tier (×0.92)` kicks in (`$90 × 0.92 = $82.80`).
5. Check `Already Barebones` -> verify Untested/RAM/SSD deductions are skipped.
6. Edit a rule (e.g., change `hardware_no_ram` from `-15` to `-20`), click **Save**, **refresh the browser**, and confirm `-20` persisted and the sandbox reflects it.
7. Click **Reset to Defaults** and confirm everything restores cleanly.

- [x] **Phase 1 Verified by User**

---

## Phase 2: Compact Desktop Spreadsheet Grid & Mechanical Copy Outputs

**Goal:** Build the main daily-use **Suggested Price Calculator** as a dense, keyboard-fast desktop spreadsheet with live order-wide volume tiers and 1-click Copy buttons for pasting into Excel, Google Sheets, Email, or WhatsApp.

### What Gets Built
- **Main Calculator UI (`public/index.php`, `views/partials/quote-grid.php`, `views/partials/summary-bar.php`):**
  - Dense spreadsheet table optimized for `Tab` / `Enter` keyboard speed:
    - `Model / Query` | `Retail $` | `STR %` | `Type` | `Screen` | `Barebones` | `Untested` | `No RAM` | `No SSD` | `GPU` | `Touch / 2in1 / RGB` | `Qty` | **`Suggested Unit $`** | **`Line Total`** | `Math` (`?`)
  - New rows default to warehouse barebones standards (`Untested`, `No RAM`, `No SSD` checked).
  - **Live Order-Wide Volume Recalculation:** Changing any row's `Qty` recalculates total units across *all* rows and updates every row's suggested price immediately.
  - **Sticky Summary Bar:** Total Units, Active Tier (`<100`, `100+`, `1,000+`), Next-Tier Upsell Nudge (e.g., *"88 units — add 12 more to unlock 100+ tier"*), and Grand Total.
  - **Row Math Trace Drawer/Popover:** Click `?` on any row to inspect the exact step-by-step math behind its suggested price.
- **Mechanical Copy & Export (`public/assets/js/clipboard.js`):**
  - **Copy for Excel / Sheets (TSV):** Copies clean tab-separated columns so `Ctrl+V` lands cleanly into spreadsheet cells.
  - **Copy Quote Text:** Copies a clean, readable breakdown for pasting into Email or WhatsApp.
  - **Export CSV:** Downloads a UTF-8 BOM (`\uFEFF`) CSV file that opens cleanly in Microsoft Excel.

### How You Test Phase 2 Yourself
1. Open `http://localhost/.../pricing/b2b-pricing-app/public/index.php`.
2. Add Row 1: `Dell Latitude 5310`, Retail `$180`, Qty `60` using `Tab` across cells.
3. Add Row 2: `Dell Latitude 5300`, Retail `$150`, Qty `55`.
4. Confirm the top bar shows **115 Total Units** and automatically activates the **100+ Volume Tier** across *both* rows.
5. Lower Row 2 Qty to `30` (90 total units) -> verify the **Next-Tier Nudge** says *"Add 10 units to unlock 100+ tier"* and shows estimated savings.
6. Click the `?` **Math** button on Row 1 and verify every multiplier/deduction matches your Settings.
7. Click **Copy for Excel / Sheets**, open Excel or Google Sheets, press `Ctrl+V`, and confirm all columns line up cleanly.
8. Click **Copy Quote Text**, paste into Notepad/WhatsApp, and verify it reads cleanly.
9. Click **Export CSV** and open it in Excel to confirm clean formatting.

- [x] **Phase 2 Verified by User**

---

## Phase 3: Mechanical Paste Bar & Saved Market Research Table

**Goal:** Enable pasting structured research data directly into the calculator (ready for the Chrome Extension) and storing/searching reusable model baselines in SQLite.

### What Gets Built
- **Backend Research Layer:**
  - `src/Repositories/MarketResearchRepository.php` (`upsertResearch`, `searchModels`, `getAll`, `findById`, `deleteById`)
  - `src/Services/ResearchParser.php` (parses Chrome Extension JSON, tab-separated spreadsheet rows, or simple key-value text)
  - `public/api/ingest-research.php` (`POST` JSON or raw pasted text -> validates, computes STR if omitted, upserts to `market_research`; includes CORS + `OPTIONS` preflight for `https://www.ebay.com`)
  - `public/api/models.php` (`GET ?q=...` autocomplete, `GET ?all=1` list, `DELETE ?id=...`)
- **Mechanical Paste Bar (`views/partials/paste-bar.php`):**
  - Compact input box right above the spreadsheet grid: paste JSON or TSV -> immediately parses and adds a pre-filled row to the grid (with a toggle for *"Also save to local Research DB"*).
  - Model autocomplete wired into the `Model / Query` cell of the spreadsheet grid (selecting a saved model fills Retail `$`, STR `%`, Type, Screen, and Barebones flag automatically).
- **Saved Research Page (`public/research.php`):**
  - Compact searchable table of all saved `market_research` baselines.
  - Shows a **Stale** badge if a record is older than 30 days.
  - Quick **Edit**, **Delete**, **Add Manual Baseline**, and **Send to Grid** buttons.

### How You Test Phase 3 Yourself
1. Copy this sample JSON payload (exact format the Chrome Extension will output):
   ```json
   {"source":"ebay-research-ext-v1","search_query":"Dell Latitude 5420 i5 11th","avg_sold_price":185.50,"total_sold":420,"avg_active_price":210.00,"total_active":180,"sell_through_rate":70.0,"device_type":"Laptop","make":"Dell","screen_tier":"Medium","is_barebones_baseline":0}
   ```
2. On `index.php`, paste it into the **Paste Extension Data** box (with *Save to DB* checked) -> confirm a new row appears instantly with `$185.50` retail, `70%` STR, and a calculated suggested price.
3. Click the **Saved Research** nav tab (`research.php`) -> confirm `Dell Latitude 5420 i5 11th` is stored in SQLite.
4. Go back to `index.php`, click into a blank row's `Model / Query` cell, type `5420` -> confirm autocomplete pops up and auto-fills the row on selection.
5. Try pasting a simple 1-line TSV row (`HP ProBook 450 G8	195	120	220	80`) into the Paste Bar -> confirm it parses cleanly too.

- [x] **Phase 3 Verified by User**

---

## Phase 4: Standalone Chrome Extension (Scrape eBay Seller Hub -> Copy)

**Goal:** Build the Manifest V3 Chrome Extension so you can scrape live eBay Seller Hub Product Research numbers and **1-click Copy** them into your Pricing App or a spreadsheet—100% mechanical, zero network/CORS friction.

### What Gets Built
- `chrome-extension/manifest.json` (Manifest V3; minimal permissions: `activeTab`, `scripting`, `storage`, `clipboardWrite`; host permissions: `https://www.ebay.com/sh/research*`)
- `chrome-extension/scripts/content-ebay-research.js` (resilient label-based parser extracting active Search Query, Avg Sold Price, Total Sold, Avg Active Price, Total Active, and calculating STR without relying on brittle obfuscated CSS class names)
- `chrome-extension/popup/popup.html`, `popup.css`, `popup.js`:
  - Clean preview card showing extracted numbers in **editable inputs** (so you can manually correct a field if eBay changes its page layout).
  - Quick selectors: `Device Type` (`Laptop` / `Chromebook` / `Toughbook`), `Make` (`Apple` / `Dell` / `HP` / `Lenovo` / `Other`), `Screen Size` (`Small` / `Medium` / `Large`), and `Already Barebones` toggle.
  - **Copy for Pricing App (JSON)** — primary button, copies structured JSON to clipboard with `"Copied!"` confirmation.
  - **Copy Row for Excel (TSV)** — secondary button, copies a single spreadsheet-ready row.
- `chrome-extension/icons/icon-128.png`

### How You Test Phase 4 Yourself
1. Open Chrome -> go to `chrome://extensions` -> enable **Developer mode** -> click **Load unpacked** -> select `pricing/chrome-extension/`.
2. Open **eBay Seller Hub -> Product Research (Terapeak)** and run a search (e.g., `Dell Latitude 5420 i5`).
3. Click the extension icon -> confirm it reads the Search Query, Avg Sold, Total Sold, Avg Active, Total Active, and STR %.
4. Adjust dropdowns if needed (e.g., `Dell`, `Medium`) and click **Copy for Pricing App (JSON)**.
5. Switch to your XAMPP `index.php` tab, paste into the **Paste Extension Data** box -> confirm the model lands in the spreadsheet grid with its suggested B2B price calculated immediately.
6. Test **Copy Row for Excel (TSV)** and paste directly into Excel/Google Sheets to confirm clean columns.

- [ ] **Phase 4 Verified Live on eBay Seller Hub (Chrome & Edge)** *(Code built; awaiting live warehouse test)*

---

## Phase 5: Optional 1-Click Direct Push to XAMPP & Real-World Polish

**Goal:** Once you are happy with the mechanical Copy/Paste workflow, add optional **1-click Send to XAMPP** directly from the extension popup and apply any real-world UI/formula tweaks you noticed while testing Phases 1–4.

### What Gets Built
- `chrome-extension/utils/storage.js` — saves your local XAMPP endpoint URL (default: `http://localhost/AtHome-WarehouseSystems-main/pricing/b2b-pricing-app/public/api/ingest-research.php`) and remembers your last-used dropdown defaults.
- `chrome-extension/scripts/background.js` — Manifest V3 service worker sending the `POST` request cleanly (avoiding page-level mixed-content issues) and flashing a green `OK` badge on success.
- Add **"Send to Local App (XAMPP)"** button + collapsible **Server URL** setting inside `popup.html` / `popup.js` + `http://localhost/*` host permission in `manifest.json`.
- Any polish items collected from your Phase 1–4 tests.

### How You Test Phase 5 Yourself
1. Reload the unpacked extension in `chrome://extensions` and/or `edge://extensions`.
2. Open the extension popup -> click the `⚙` settings toggle -> verify/update your XAMPP URL -> save.
3. On an eBay Seller Hub Product Research page, click **Send to XAMPP**.
4. Confirm the popup shows a green **`✓ Saved!`** confirmation and the toolbar icon flashes **`OK`** (no copy/paste needed).
5. Refresh `research.php` in XAMPP -> confirm the model is saved in SQLite and immediately available in `index.php` autocomplete.

- [ ] **Phase 5 Verified Live on XAMPP (Chrome & Edge)** *(Code built; awaiting live warehouse test)*

---

## Phase 6 (Future): Promote to Warehouse Systems Module #6 (`/app`)

When the standalone app is battle-tested and ready to join the main portal:
1. Move `pricing/b2b-pricing-app/` -> `app/pricing/` (keep `chrome-extension/` standalone).
2. Point `src/Database/Connection.php` to `app/core/Database.php` using `data/db/pricing.db`.
3. Wrap pages and APIs with `AuthGuard::check()`, `Security::validate()` CSRF checks, and `log_audit_event()`.
4. Add an optional shared API key setting for Chrome Extension `POST` calls.
5. Add the 6th module card (**Pricing Engine**) to `app/index.php`.

---

## Appendix: Default Rules & Formula Reference (`default_rules.sql`)

| `rule_key` | Category | Operator | Default | Meaning |
| :--- | :--- | :--- | ---: | :--- |
| `base_wholesale_multiplier` | `base` | `multiply` | `0.80` | 20% below retail baseline (< 100 units) |
| `condition_untested` | `condition` | `multiply` | `0.75` | 25% discount for untested units (good screen) |
| `hardware_no_ram` | `hardware` | `add` | `-15.00` | Deduction when missing RAM |
| `hardware_no_ssd` | `hardware` | `add` | `-15.00` | Deduction when missing SSD |
| `hardware_dedicated_gpu` | `hardware` | `add` | `35.00` | Adder for dedicated GPU |
| `screen_small` | `screen` | `add` | `-10.00` | 11"–13" screen adjustment |
| `screen_medium` | `screen` | `add` | `0.00` | 14"–15" screen baseline |
| `screen_large` | `screen` | `add` | `15.00` | 16"+ screen adjustment |
| `feature_touchscreen` | `feature` | `add` | `10.00` | Touchscreen adder |
| `feature_2in1_x360` | `feature` | `add` | `10.00` | 2-in-1 / x360 hinge adder |
| `feature_rgb` | `feature` | `add` | `10.00` | RGB keyboard adder |
| `str_slow_mover_threshold` | `velocity` | `setting` | `15.00` | Apply slow-mover discount when STR < 15% |
| `str_slow_mover_multiplier` | `velocity` | `multiply` | `0.92` | Extra 8% discount on slow movers |
| `volume_tier_100_threshold` | `volume` | `setting` | `100` | Order-wide units to unlock Tier 2 |
| `volume_tier_100_multiplier` | `volume` | `multiply` | `0.92` | 8% order-wide discount (100–999 units) |
| `volume_tier_1000_threshold` | `volume` | `setting` | `1000` | Order-wide units to unlock Tier 3 |
| `volume_tier_1000_multiplier` | `volume` | `multiply` | `0.85` | 15% order-wide discount (1,000+ units) |
| `floor_standard` | `floor` | `add` | `20.00` | Minimum unit price (Laptop / Chromebook) |
| `floor_toughbook` | `floor` | `add` | `50.00` | Minimum unit price (Toughbook) |
| `calc_deduct_hardware_before_multipliers` | `formula` | `setting` | `0` | `0` = multiply first then deduct RAM/SSD; `1` = deduct RAM/SSD before multipliers |
