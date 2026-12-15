# 📦 IQA Metal Warehouse Systems — AI Agent Workspace Guidelines (GEMINI.md)

## 1. Core Architecture & Zero-Dependency Philosophy
- **Strict Zero-Dependency Stack**: Build exclusively with **Vanilla PHP 8.0+**, **Vanilla JavaScript (ES6+)**, and **Vanilla CSS3**.
- **XAMPP PHP 8.0 Compatibility**: Local XAMPP runs **PHP 8.0.30** — NEVER use PHP 8.1+-only functions or syntax (such as `array_is_list()`, `enum`, or `readonly`) without a PHP 8.0-compatible fallback.
- **NO Frameworks or Build Tools**: NEVER introduce Node.js build steps, `npm`/`yarn` dependencies, Webpack/Vite bundlers, Composer packages, or heavy external PHP libraries.
- **Portability (Windows / XAMPP / Linux)**: Always use `__DIR__` for file includes/requires (e.g., `require_once __DIR__ . '/../core/Database.php';`) to ensure seamless execution across local XAMPP and production hosting.
- **Real-Time Sync via SSE**: Prefer Server-Sent Events (`api/sync_stream.php` + `sync.js`) monitoring database `filemtime` and WAL caches over client-side polling timers.

---

## 2. Database & Data Integrity Standards
- **Centralized Connection Pool**: Access databases via `core/Database.php` using `Database::getConnection($db_name)` or convenience methods (e.g., `Database::orders()`, `Database::customers()`, `Database::warehouse()`).
- **100% Prepared Statements**: Every SQL query with dynamic parameters MUST use PDO prepared statements with bound parameters (`$stmt->prepare()` / `$stmt->execute()`). NEVER concatenate or interpolate variables into SQL strings.
- **Mandatory SQLite Pragmas**: All SQLite connections must maintain:
  ```sql
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  ```
- **Self-Healing Schemas**: Centralize all table definitions and column migrations inside `Schema::ensure()` or module schema guards. NEVER run ad-hoc `ALTER TABLE` statements inside page controllers or view templates.
- **Audit Logging**: Every database mutation (INSERT, UPDATE, DELETE) must record an audit entry using `log_audit_event()`.

---

## 3. Security, Authentication & File Uploads
- **Strict CSRF Validation**: Every POST, PUT, DELETE, or state-changing AJAX endpoint must validate CSRF tokens via `Security::validate($_POST['csrf_token'] ?? '')`.
- **Authentication Guard & Return-to-Origin Login**: Enforce `AuthGuard::check()` across all protected pages and endpoints (`orders/core/auth.php` delegates to `AuthGuard::check()`). AJAX/API requests must return `401 Unauthorized` JSON when unauthenticated.
  - **Preserve `return_url` Everywhere**: When users log in from any location (`app/`, `/orders/?view=...`, `/marketing/`, `/tech/`, `/store/`), bring them back to that exact location via `AuthGuard::resolveReturnUrl()` (`POST` → `GET` → same-origin `HTTP_REFERER`, suppressed on `?logged_out=1`). Only fall back to the role-based `/orders` dashboard when no valid `return_url` exists.
  - **Do NOT weaken `AuthGuard::sanitizeReturnUrl()`**: Keep strict protection against open redirects (`//`, `://`), CRLF/backslash injection, and `login.php`/`logout.php` redirect loops. Do NOT hardcode bare `orders/core/login.php` redirects that drop `return_url`.
- **Credential & Key Protection**: NEVER expose raw API keys (e.g., Gemini Vision API key) or database filesystem paths in client-facing JSON endpoints.
- **Media Ingest Optimization**: All uploaded photos must be processed at ingest time via `MediaManager`:
  - Convert to WebP format immediately (no Zip-on-demand compression).
  - Store partitioned on disk by `YYYY/MM/`.
  - Maintain cascading physical deletion (raw archive, optimized WebP, thumbnail, and DB records).

---

## 4. Physical Warehouse UI/UX & Hardware Constraints
- **Touch-First Accessibility**: All buttons, inputs, and interactive controls must have a minimum touch target of **48x48px** to accommodate warehouse barcode scanners, iPads, and rugged touch terminals.
- **No Hover-Dependent Logic**: Never hide essential actions or data exclusively behind `:hover` states.
- **High-Contrast & HSL Design Tokens**: Maintain high-contrast palettes, glassmorphic surfaces, and responsive layouts readable under bright or variable warehouse lighting.
- **Global `orders/assets/styles/style.css` Isolation & Anti-Flicker**: Legacy global rules in `orders/assets/styles/style.css` hide `th` (`display: none`), shift `table` (`margin-top: -16px`), scale hovered table cells (`tr:hover td { transform: scale(1.01) }`), shift focused inputs (`transform: translateY(-1px)`), and inject a green checkmark SVG (`padding-right: 44px; animation: inputSuccessPop`) onto filled inputs. Any new table, spreadsheet, or modal importing `style.css` MUST explicitly override those rules (`th { display: table-cell }`, `transform: none`, `background-image: none`, `[hidden] { display: none !important }`), use `html { scrollbar-gutter: stable }` to prevent modal scrollbar jumps, and avoid combining `backdrop-filter: blur()` with infinite CSS animations on Windows Chromium.
- **Flat XML Label Generation**: Generate thermal `.odt` labels using dependency-free Flat XML (FODT). NEVER introduce `ZipArchive` for label generation.
- **Windows Integration**: Preserve compatibility with Windows host launching scripts (e.g., `api/open_windows_file.php`).

---

## 5. Domain Invariants & Business Logic
- **UTF-8 BOM on CSV Downloads**: All client-side CSV exports must prepend the UTF-8 Byte Order Mark (`\uFEFF`) as the first byte for seamless Microsoft Excel compatibility.
- **Trends Velocity Column Ordering & Exact Pricing (Do Not Touch)**:
  - In `orders/pages/partials/trends_tab_velocity.php`, keep the **`Avg Price`** column header rendered **before** the **`Details`** column. Never rename or invert this order (verified by `tests/Integration/InvariantsTest.php`).
  - In `orders/pages/partials/trends_data.php`, **NEVER average `items.unit_price`** (`AVG(items.unit_price)` is forbidden). Rows MUST be grouped by customer (`COALESCE(items.customer_id, orders.customer_id)`), item details (`brand, model, series, cpu, description, notes`), and exact whole-dollar unit price (`ROUND(items.unit_price, 0)`), displaying `MAX(ROUND(items.unit_price, 2)) as avg_price`. Only combine orders when customer, item, and whole-dollar price match.
- **Standalone Under-Development Isolation (`/pricing/`)**:
  - The `/pricing/` directory (`b2b-pricing-app/`, `chrome-extension/`, `edge-extension/`) is **currently under active standalone development** (see `pricing/ROADMAP.md`) and is NOT yet integrated into the main `/app` portal. Future agents working on the main app MUST NOT move, refactor, delete, or wire `/pricing/` into `/app` unless explicitly instructed.
- **Chart.js Hidden Canvas Lifecycle**: When canvases reside in tabbed views with `display: none`, always destroy previous instances via `Chart.getChart(id)?.destroy()` and dispatch chart initialization with a ~50ms timeout upon tab switching.
- **Foreign Key Safety on Uploads**: When attaching photos to a warehouse location/shelf, verify or ensure the parent location exists (`INSERT OR IGNORE INTO locations (location_code, status) VALUES (?, 'Idle')`) before inserting into `location_photos`.
- **Warehouse Smart Inventory Finder & Case-Safe Location Joins**: On `/orders/index.php?view=warehouse`, `smart_finder_panel.php` + `warehouse_smart_finder.js` + `api/warehouse_smart_finder.php` provide a keyboard-first spreadsheet combined with the dynamic any-shelf `inventory_modal.php` (`api/warehouse_shelf_audit.php`). Always join `inventory` to `locations` via exact primary-key match (`LEFT JOIN locations l ON i.location_code = l.location_code`) — never `LOWER(...) = LOWER(...)` — because legacy case-variant rows (`M-3` vs `m-3`) would duplicate inventory lines; deduplicate facet labels case-insensitively in PHP instead.
- **Tech Bench Log Editing & BIOS Lock Persistence (`/tech/pages/logs.php`)**: Hardware Intake supports `📌 Lock Pick` (`#intake_pin_bios`, persisted in `localStorage`) to hold `BIOS Security Lock` across resets, modal reopens, barcode scans, and Smart Label selection. Log edits via `tech/api/request_actions.php` MUST keep split CPU columns (`cpu_specs`, `cpu_gen`, `cpu_cores`, `cpu_speed`, composed `cpu`), `screen_res`, `battery_specs`, `cosmetic_grade`, and `ready_for_warehouse` synchronized across both `tech.db` (`logs`) and `labels.db` (`items`).
- **Customer Registry Lifecycle & Return Navigation**:
  - **One-Time Consumed Return Handoff**: When navigating to `checkout.php`, the server records `$_SESSION['return_customer_id']` and `$_SESSION['last_viewed_order_id']`. When returning back to `index.php` (such as browser back on iPhone/Safari), PHP server-renders the customer details and fulfillment history directly into `#side-details`, auto-scrolls to the viewed order row, and immediately unsets `$_SESSION['return_customer_id']`.
  - **Explicit Breadcrumb Reset**: Clicking the `1 Customers` breadcrumb (`index.php?reset=1` calling `clearActiveCustomer()`) MUST always clear client storage (`sessionStorage`/`localStorage`), purge session customer state, and render the default blank view (`Select a customer on the left to see full details.`). Never allow sticky storage or session caching to force-select a customer on a clean visit without an explicit `#customer-CUST-xxx` URL hash or query parameter.

---

## 6. AI Agent Behavior & Token Optimization
- **Be Concise and Direct**: Focus on delivering clean, working code. Avoid unnecessary conversational preambles, conceptual lectures, or restating the entire prompt.
- **Surgical Edits**: Provide targeted diffs or surgical replacement blocks. NEVER reprint entire multi-hundred-line files when modifying a few lines.
- **Targeted Code Inspection**: Read specific line ranges with `view_file` or use `grep_search` rather than dumping entire files or bulk directories into context.
- **Preserve Documentation & Comments**: Maintain existing code comments, docstrings, and architectural notes unless explicitly asked to modify them.
