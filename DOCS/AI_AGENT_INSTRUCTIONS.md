# 🤖 AI Agent Instructions & Architecture Guidelines 9/16/2026 11:26 AM

## 🎯 Overview
This document is for future AI coding assistants working on the **IQA Warehouse Systems**. This project is a lean, high-performance ecosystem designed for speed and reliability in a physical warehouse environment.

---

## 🛠️ Tech Stack & Philosophy
1.  **No Frameworks & PHP 8.0 Compatibility**: We avoid heavy PHP frameworks or Node.js build steps. Stick to **Vanilla PHP 8.0+** (XAMPP runs PHP 8.0.30 — never use unguarded PHP 8.1+ features like `array_is_list()`, `enum`, or `readonly`), **Vanilla JS**, and **Vanilla CSS**.
2.  **SQLite First**: Data is stored in modular `.sqlite` files. Use `includes/db.php` (Labels) or `core/database.php` (Orders) for connections.
3.  **Real-Time SSE Sync**: Rather than heavy client-side polling timers, use Server-Sent Events (`api/sync_stream.php` + `sync.js`) for synchronization. Monitor `filemtime` on database files and WAL write cache.
4.  **Schema Guard**: Always maintain the "Self-Healing" pattern. If you add a column, update the `schema_guard.php` (Labels) or the database initialization logic (Orders).
5.  **Flat XML (FODT)**: Do NOT use ZipArchive for label generation. Generate Flat XML ODT files as they are portable and dependency-free.
6.  **Premium UI**: Every UI element must feel premium. Use HSL colors, glassmorphism, smooth transitions, and high contrast for warehouse visibility.
7.  **Modular Media & Ingest-Time Optimization**: Never compress images on HTTP demand (Zip-on-Demand). Always convert incoming camera/photo uploads to WebP on ingest (~200-300KB web view, 160x160 thumb) and partition on disk by `YYYY/MM/`.

---

## 🏗️ Structural Rules
- **Absolute Paths**: Always use `__DIR__` for PHP requires to ensure portability across XAMPP environments.
- **Audit Logging**: Every mutation (Insert/Update/Delete) MUST trigger an audit entry. Use the `log_audit_event()` helper.
- **Technical Fingerprinting**: Before adding new hardware, check for exact technical duplicates to prevent inventory clutter.
- **Media Ingestion & Cascading Deletion**: All photo uploads must be processed via `MediaManager::processUpload()` or `processBase64()`. Deletions must cascade across physical disk files (archive, optimized, thumb) and database records (`location_photos`).

---

## 🚨 Critical Constraints
- **PowerShell Integration**: The Label system uses PowerShell for direct file launching on Windows hosts. Maintain `api/open_windows_file.php` compatibility.
- **iOS Safari Optimization**: Many warehouse devices are iPads/iPhones. Ensure all CSS uses `48px` touch targets and avoids `:hover` dependent logic for critical actions.
- **Camera & Live Viewfinder Access**: Use `navigator.mediaDevices.getUserMedia` with fallback to native file pickers (`<input type="file" capture="environment">`). Support front/rear camera toggling with stream teardown via `track.stop()`.
- **Warehouse Location Status Isolation**: Global status dropdowns must filter to `location_code IS NULL OR location_code = '' OR location_code = 'GLOBAL'` with `GROUP BY name` to prevent custom per-shelf statuses from polluting the global options. Joins on `location_statuses` for colors must use grouped subqueries to avoid duplicating location rows.
- **Foreign Key Safety on Uploads**: When uploading photos for a shelf/location, ensure the `locations` record exists (`INSERT OR IGNORE INTO locations (location_code, status) VALUES (?, 'Idle')`) before inserting into `location_photos` to prevent SQLite foreign key constraint failures.
- **No Global JS Variables**: Scope all JS within modules or `DOMContentLoaded` listeners to prevent collisions.
- **Login Return-to-Origin Preservation**: All Sign In links, logout handoffs, and auth guards (`core/Auth.php`, `orders/core/auth.php`, `tech/core/auth.php`, `index.php`, `orders/core/login.php`, `tech/core/login.php`) MUST preserve `return_url` via `AuthGuard::sanitizeReturnUrl()` and `AuthGuard::resolveReturnUrl()` so users return to the exact page they signed in from instead of defaulting to `/orders`. Do NOT weaken open-redirect, CRLF, or login/logout loop guards.
- **Trends Table Column Ordering & Exact Pricing**: In the Model Demand Velocity table (`trends_tab_velocity.php` / `trends_data.php`), **Avg Price** MUST remain labeled `Avg Price` and rendered before **Details** — do NOT reverse or rename it. **NEVER use `AVG(items.unit_price)`** in the velocity query: rows MUST split by customer (`COALESCE(items.customer_id, orders.customer_id)`), item details, and whole-dollar price (`ROUND(items.unit_price, 0)`), only combining when all of those match.
- **Pricing Module Isolation (`/pricing/`)**: `/pricing/` (`b2b-pricing-app/`, `chrome-extension/`, `edge-extension/`) is currently under standalone development and NOT part of the live main app portal yet. Do NOT touch, move, or refactor `/pricing/` during main-app tasks unless explicitly asked.
- **Chart.js Hidden Canvas Handling**: In tabbed views, canvases starting with `display: none` report `0x0` dimensions. Always destroy previous instances via `Chart.getChart(id)?.destroy()` and dispatch chart initialization with a ~50ms timeout upon tab switching.
- **Dual-Axis Performance Switcher & Live Matrix Feedback**: Pricing curves support mode toggling (`setPricingChartViewMode('split' | 'combo')`) persisted to `sessionStorage`. Inline matrix changes trigger `showMatrixSaveToast()` and animate modified cells with `.cell-saved-pulse`.
- **Customer Profile Intelligence & Empty States**: Company names across Trends tables link to `#customerProfileModal` via `openCustomerProfileModal()`. Search filters display styled empty states (`.global-no-results` / `.no-results-row`) with single-click filter resets.
- **CSV UTF-8 BOM**: All client-side CSV downloads must include the UTF-8 Byte Order Mark (`\uFEFF`) as the first byte for Excel compatibility.
- **Leads CRM Sorting & Search Synergy**: Leads table sorting relies on `data-sort-val` attributes on all 9 columns. Multi-word search keywords must highlight via `highlightLeadNodeWords()` without clearing or breaking active status tab filters.
- **Global `style.css` Override & Anti-Flicker Discipline**: Because `orders/assets/styles/style.css` sets global `th { display: none }`, `table { margin-top: -16px }`, `tr:hover td { transform: scale(1.01) }`, `input:focus { transform: translateY(-1px) }`, and filled-input checkmark SVGs (`padding-right: 44px; animation: inputSuccessPop`), all modern tables/spreadsheets/modals (e.g. `.sf-table`, `.log-table-container`, `#editModal`, `.sf-cell-popover`) MUST explicitly reset those rules and add `[hidden] { display: none !important }` when setting `display: flex`. Avoid `backdrop-filter: blur()` paired with continuous animations on full-screen modals on Windows Chromium, and use `AbortController` on live-filtered `fetch()` loops.
- **Warehouse Smart Inventory Finder & Any-Shelf Hub**: `/orders/index.php?view=warehouse` renders `smart_finder_panel.php` (`warehouse_smart_finder.js` + `api/warehouse_smart_finder.php`) with smart query syntax, floating viewport-clamped cell editing, Undo/Redo, UTF-8 BOM CSV export, SSE sync, and direct hooks into the upgraded `inventory_modal.php` (`api/warehouse_shelf_audit.php`) for global Rapid Inbound Intake and any-shelf Audit & Reconciliation. Keep `inventory` → `locations` joins exact (`i.location_code = l.location_code`) to avoid duplicating rows on legacy case-variant shelves.
- **Tech Logs BIOS Lock & Full-Spec Edit Sync**: `/tech/pages/logs.php` persists the `BIOS Security Lock` pick (`#intake_pin_bios` in `localStorage`) across resets and autofills. Its `Edit Log Entry` modal (`tech/api/request_actions.php`) syncs split CPU fields (`cpu_specs`, `cpu_gen`, `cpu_cores`, `cpu_speed`, composed `cpu`), `screen_res`, `battery_specs`, `cosmetic_grade`, and `ready_for_warehouse` to both `tech.db` and `labels.db`.

---

## 🧪 Testing Protocol
1.  **DB Check**: After any schema change, delete a test DB and let the `Schema Guard` rebuild it.
2.  **ODT Validation**: Verify generated `.odt` files open in LibreOffice without "Corrupt File" warnings (check XML well-formedness).
3.  **Responsive Audit**: Test in a mobile-width browser to ensure the Sidebar and Action Grids don't break.
4.  **Media & Camera Verification**: Test photo uploads with both multi-part file uploads and live camera snapshots. Verify WebP conversion, thumbnail generation, disk cleanup on delete, and `YYYY/MM/` date partitioning.
5.  **Chart & Tab Verification**: Verify Trends charts re-render sharply when switching tabs, and CSV exports open cleanly with proper accents/currency in Excel.
