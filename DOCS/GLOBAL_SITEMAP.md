# 🗺️ Global System Sitemap - IQA Warehouse Systems 9/16/2026 11:26 AM

This sitemap outlines the comprehensive multi-module ecosystem of the IQA Warehouse Systems.

---

## 📍 Root `/app/`
- `index.php`: Master Portal & Navigation Landing Page.
- `GEMINI.md`: AI Agent Workspace Guidelines and Domain Invariants.
- `roadmap.md`: System-wide multi-phase engineering evolution roadmap.
- `core/`: Shared platform utilities and services:
  - `ApiResponse.php`: Terminating JSON responder (output buffer cleaning, HTTP status codes, standard envelope, CSRF/auth guards).
  - `Database.php`: Centralized singleton PDO connection pool for all 10 SQLite databases (mandatory WAL mode, busy timeout 5000, foreign keys ON).
  - `Schema.php`: Central self-healing database table migrations and repair registry across 30 tables.
  - `Security.php`: Central CSRF token generation/validation, 256-bit PPP sequence keys, and numeric sanitizers.
  - `Auth.php`: Universal role-based authentication guard (`AuthGuard::check()`) with CLI non-interactive detection, `401` JSON API responses, and open-redirect-safe return-to-origin helpers (`AuthGuard::sanitizeReturnUrl()`, `AuthGuard::resolveReturnUrl()`).
  - `UI.php`: Server-side UI component engine (`stat_card`, `badge`, `csrf_field`, `modal`, notifications).
  - `Company.php`: Dynamic company branding and currency fallback configuration.
- `assets/`:
  - `js/app_sync.js`: Universal real-time sync client and Livewire-style smart DOM diffing engine.
- `setup/`: Modular system setup, environment diagnostics, and database provisioner:
  - `index.php`: 22-line clean front controller.
  - `src/SetupController.php`: Wizard business logic and migration runner.
  - `views/`: Step templates (`step1_env.php`, `step2_presets.php`, `step3_dbs.php`, `step4_users.php`, `challenge.php`, `success.php`).
  - `assets/`: Standalone `setup.css` and `setup.js`.
- `tests/`: Automated Health & Regression Test Suite:
  - `run.php`: Master CLI test runner (`php tests/run.php`).
  - `TestRunner.php` & `Assert.php`: Zero-dependency test harness and colorful ANSI reporter.
  - `Unit/`: `SecurityTest.php`, `ApiResponseTest.php`.
  - `Integration/`: `DatabaseHealthTest.php`, `SchemaRegressionTest.php`, `InvariantsTest.php`.
- `DOCS/`: System-wide architectural specifications:
  - `MARKETING_ENGINEERING_MANDATE.md`: Canonical rules for marketing and template synchronization.
  - `AI_AGENT_INSTRUCTIONS.md`: Core developer rules and system constraints.
  - `AI_TECHNICAL_DEEP_DIVE.md`: Architectural shortcuts, DB sync patterns, and token-saving tips.
  - `GLOBAL_SITEMAP.md`: This comprehensive ecosystem directory.
  - `CODE_REVIEW_CHECKLIST.md`: Zero-trust code review quality checklist.
- `sampleWHdata/`: Standalone offline intake and hardware auditing utility.
- `pricing/` *(Under Active Standalone Development — Do Not Touch During Main App Tasks)*: Standalone B2B Pricing Engine (`b2b-pricing-app/`) and Chrome/Edge eBay Research Clipper extensions (`chrome-extension/`, `edge-extension/`). Not yet integrated into `/app`; tracked separately in `pricing/ROADMAP.md`.

---

## 🏷️ Module: Labels (`/labels/`)
*Focus: Individual unit intake, hardware spec editing, and high-fidelity thermal label printing.*

- `index.php`: Dashboard (Stats & Quick Inventory Search).
- `labels.php`: Main Inventory Tracker.
- `new_label.php`: Rapid Unit Intake Form.
- `hardware_view.php`: Technical Spec Editor & Hardware Details.
- `api/`:
  - `add_label.php`: Database insertion and validation.
  - `reprint_label.php`: Flat XML (`.fodt`) generation (portable, zero ZipArchive dependency).
  - `open_windows_file.php`: Native Windows file launcher helper.
- `db/`: SQLite databases (`labels.sqlite`, `audit.sqlite`, `orders.sqlite`, `rolodex.sqlite`).
- `templates/`: Flat XML LibreOffice master templates.
- `exports/`: Destination directory for generated thermal print jobs.

---

## 📊 Module: Orders & CRM (`/orders/`)
*Focus: B2B relationship management, warehouse locations, modular media/camera pipeline, and batch order fulfillment.*

- `index.php`: Front router (routes views via `?view=` query parameter).
- `pages/`:
  - `warehouse.php`: Stock and multi-tier physical storage location management.
  - `inbound.php`: Embedded AI intake terminal.
  - `customer_registry.php`: Canonical B2B account roster.
  - `leads.php`: CRM interaction hub with real-time SSE sync, 9-column sorting, urgency badges, live keyword search highlighting, and 1-click CSV exports.
  - `new_order.php`: Batch order and invoice builder.
  - `checkout.php`: B2B manifest builder and standardized CSV export.
  - `trends.php`: Historical BI analytics with modular multi-tab architecture, CPU pricing modals, accounting-grade charts, and demand velocity.
  - `partials/`: Modular page views including `warehouse/smart_finder_panel.php` (keyboard-first cross-zone smart spreadsheet with omnibox query syntax, floating cell editor, Undo/Redo, TSV/CSV export, and live SSE sync), `warehouse/inventory_modal.php` (unified Rapid Inbound Intake with dynamic 4-sector specs & Smart Inferred Pricing + Dynamic Any-Shelf Audit & Reconciliation Sync), `camera_modal.php` (Live HTML5 viewfinder, lens toggle, snap/preview, file drop zone), `trends_tab_velocity.php` (Avg Price header before Details, per-customer/per-price exact rows, buyer links, CSV export), `trends_tab_pricing.php` (ASP & Valuation Split and Dual-Axis Combo charts, ledger, CSV export), `trends_tab_cpu.php`, `trends_tab_customers.php` (1-click customer intelligence links), `b2b_untested_matrix.php` (live save toasts), `tested_market_tab.php`, `trends_actions.php`, `trends_data.php` (exact whole-dollar per-customer/item velocity grouping, no price averaging), `trends_widgets.php`, `trends_modals.php` (`#customerProfileModal`, `#orderPreviewModal`, `#cpuPricingModal`).
  - `calendar.php`: Outreach scheduler with lead conversion tracking.
  - `settings.php`: Administrative control panel (schema repair, backups, audit logs).
  - `import_warehouse.php`: Batch inventory CSV intake importer.
- `api/`:
  - `warehouse_smart_finder.php`: Authenticated GET catalog returning all active inventory joined with working zones, unpacked specs, totals, and case-folded facet maps for zero-latency Smart Finder filtering.
  - `warehouse_shelf_audit.php`: Authenticated GET snapshot returning live shelf stock and recent `sold_items` history for dynamic any-shelf audit & reconciliation.
  - `update_inventory_field.php`: Inline single-field inventory mutation endpoint with CSRF/Auth guards, resolved `working_zone_name`, and dual audit logging.
  - `media_upload.php`: Universal REST upload endpoint for multipart files and Base64 live canvas snapshots.
  - `media_delete.php`: REST endpoint for cascading photo deletion (disk assets and DB metadata).
- `core/`:
  - `database.php`: Cross-DB PDO singleton with self-healing schema migrations.
  - `auth.php`: Delegates authentication to global `AuthGuard::check()` (preserving `return_url` and returning `401` JSON for `/api/`) plus forced password-change enforcement.
  - `login.php` & `logout.php`: Portal login/logout using `AuthGuard::resolveReturnUrl()` and `AuthGuard::sanitizeReturnUrl()` to return users to their originating location (falling back to role-based `/orders` views only when no `return_url` exists).
  - `Schema.php`: Database table blueprints and migration rules.
  - `MediaManager.php`: High-performance GD WebP image optimization, EXIF rotation, `YYYY/MM/` date partitioning, and cascading deletion engine.
  - `LocationPhotoProcessor.php`: Legacy location and shelf photo optimization pipeline.
  - `Storage.php`: Storage abstraction layer for SSD and spinning disk archives with subfolder resolution.
  - `BackupManager.php`: Automated `.tar` archive creation, monthly partition exports, and recovery.
- `assets/js/`:
  - `camera_uploader.js`: Universal live camera viewfinder, lens switcher, snapshot capture, and drag & drop photo upload engine.
  - `warehouse/warehouse_smart_finder.js`: Keyboard-first Smart Inventory Finder engine (omnibox syntax parser, autocomplete, grouping, floating cell editor, Undo/Redo, TSV/CSV export, SSE sync, Inventory Hub bridge).
  - `warehouse/warehouse_inventory.js`: Unified Inventory Hub controller (Rapid Inbound Intake with dynamic sector spec switching & Smart Inferred Pricing + Dynamic Any-Shelf Audit & Reconciliation).
  - `warehouse/warehouse_modals.js`: Warehouse modal controllers, shelf audits, and AJAX photo deletion.
  - `trends/`: Modular client-side logic for the Trends module (`trends_nav.js`, `trends_charts.js`, `trends_matrix.js`, `trends_details.js`, `trends_modals.js`).
- `DOCS/`:
  - `MODULAR_CAMERA_SYSTEM.md`: 5-Phase modular camera, media engine, and date-partitioned storage documentation.

---

## 📢 Module: Marketing Hub (`/marketing/`)
*Focus: Inventory-driven ad generation, outbound campaigns, canonical hardware specs, and photo vaults.*

- `index.php`: Modular front controller and strict `$allowed_modules` dispatcher.
- `config.php`: Multi-database path configuration and RBAC authentication.
- `includes/`:
  - `db.php`: Database connection handles, self-healing migrations, and `log_marketing_audit()`.
  - `header.php` / `footer.php`: Shared navigation, portal topbar, and notifications.
  - `photo_processor.php`: Automated GD-based WebP image optimization and thumbnailing.
- `modules/`:
  - `dashboard/`: Executive KPI command center and smart inventory opportunities.
  - `leads/`: Sales pipeline with bi-directional Master CRM (`customers.db`) sync.
  - `model_templates/`: Canonical hardware catalog with photo coverage badge tracking.
  - `ad_generator/`: Real-time multi-tone copy generator matched against `labels.sqlite` stock.
  - `photo_bucket/`: Hardware photo repository with drag-and-drop uploads and WebP conversion.
  - `campaigns/`: Multi-channel marketing initiatives and goal tracker.
  - `manifest/`: Reusable `ManifestGenerator` service class.
  - `reports/`: Funnel analytics, conversion velocity, and inventory marketing coverage.
  - `docs/`: Built-in interactive documentation viewer and knowledge base.
- `docs/`: Architectural blueprints, feature specifications, SOPs, and roadmap.

---

## 🛠️ Module: Technician Control Center (`/tech/`)
*Focus: Hardware testing, test yields, master spec label consolidation, component parts inventory, and warehouse shelf routing.*

- `index.php`: Master technician dashboard (daily yields, Good vs. Bad metrics, technician velocity rankings, low parts ticker).
- `pages/`:
  - `logs.php`: Hardware testing & lot intake workbench with real-time spec collision resolver, `📌 Lock Pick` BIOS Security Lock persistence, structured 4-section Edit Log modal, grade selectors, abortable live fetches, and flicker-free touch-first controls.
  - `admin_audit.php`: Administrator-only throughput audit, status change history, and pending deletion approval queue.
  - `inventory.php`: Warehouse component parts inventory (RAM, Storage, Batteries, Tools) with automated reorder warnings.
  - `labels.php`: Thermal master label directory and 1-click reprint center.
  - `settings.php`: Technician workbench presets and printer queue settings.
- `api/`:
  - `add_log.php`: Hardware test submission, spec collision resolver, and master label consolidation in `labels.db`.
  - `lookup_label.php`: Real-time spec matching against master catalog items in `labels.db`.
  - `get_logs.php`: Paginated & filtered hardware test logs with UTC-to-Pacific time conversion.
  - `search_logs.php`: Rapid serial, make, and model autocomplete search.
  - `print_label.php`: Flat XML (`.fodt`) 2x1 dual-page thermal label generator.
  - `pass_warehouse.php`: Dispatches hardware handoff flag (`ready_for_warehouse = 1`) to warehouse racks.
  - `request_actions.php`: Full-spec log edit & `labels.db` synchronization (split CPU fields, screen, battery specs, cosmetic grade, delivery status, audit logging), technician deletion requests (`delete_requested = 1`), and rate-limited status downgrades to `Bad`.
  - `admin_actions.php`: Admin approval/rejection of pending logs and hard purges.
  - `get_inventory.php`, `add_part.php`, `update_part.php`, `delete_part.php`: Parts inventory REST suite.
- `core/`:
  - `auth.php`: RBAC session validator and Pacific Timezone (`America/Los_Angeles`) enforcer.
  - `database.php`: Central connection proxy to `Database::tech()`, `labels()`, `warehouse()`, and `orders()`.
  - `login.php`: Standalone touch-optimized technician login screen.
- `DOCS/`:
  - `AI_AGENT_INSTRUCTIONS.md`: Mandatory agent rules, constraints, RBAC, and timezone invariants.
  - `AI_TECHNICAL_DEEP_DIVE.md`: Database schemas, Smart Spec Collision Engine, state machines, and API catalog.
  - `MODULE_SITEMAP.md`: Exhaustive line-by-line file directory, route inventory, and dependency matrix.
  - `CROSS_MODULE_INTEGRATION_GUIDE.md`: Protocols for connecting `/tech` to `/labels/`, `/warehouse/`, `/orders/`, and thermal barcode scanners.

