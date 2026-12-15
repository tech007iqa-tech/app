3. Database Schema Specification (/database/migrations/001_initial_schema.sql)
Table 1: market_research
Stores baselines captured via the Chrome Extension or manual entry.

id (INTEGER PRIMARY KEY AUTOINCREMENT)

search_query (TEXT UNIQUE NOT NULL) — Exact query string from Seller Hub

device_type (TEXT DEFAULT 'Laptop') — Laptop, Chromebook, Toughbook

make (TEXT DEFAULT 'Other') — Apple, Dell, HP, Lenovo, Other

model_name (TEXT) — Normalized model identifier

cpu_gen (TEXT) — Intel Gen or AMD Ryzen equivalent

screen_tier (TEXT DEFAULT 'Medium') — Small (11"-13"), Medium (14"-15"), Large (16"+)

avg_sold_price (REAL NOT NULL)

total_sold (INTEGER DEFAULT 0)

avg_active_price (REAL DEFAULT 0)

total_active (INTEGER DEFAULT 0)

sell_through_rate (REAL DEFAULT 0) — Calculated: (total_sold / (total_sold + total_active)) * 100

is_barebones_baseline (INTEGER DEFAULT 0) — 1 if query already excludes RAM/SSD/Tested; 0 if complete unit

updated_at (DATETIME DEFAULT CURRENT_TIMESTAMP)

Table 2: pricing_rules
Stores tunable adjustments so warehouse managers can modify margins without touching PHP code.

rule_key (TEXT PRIMARY KEY)

category (TEXT NOT NULL) — base, condition, hardware, screen, feature, volume, floor

label (TEXT NOT NULL)

operator (TEXT NOT NULL) — multiply or add (negative values for deductions)

value (REAL NOT NULL)

is_active (INTEGER DEFAULT 1)

Default Seed Values (default_rules.sql)
base_wholesale_multiplier: multiply 0.80 (20% below retail for orders < 100 units)

condition_untested: multiply 0.75 (25% deduction for untested units with verified good screen)

hardware_no_ram: add -15.00

hardware_no_ssd: add -15.00

hardware_dedicated_gpu: add 35.00

screen_small: add -10.00 (11"–13")

screen_medium: add 0.00 (14"–15")

screen_large: add 15.00 (16"+)

feature_touchscreen: add 10.00

feature_2in1_x360: add 10.00

feature_rgb: add 10.00

str_slow_mover_threshold: add 15.00 (Trigger threshold: STR < 15%)

str_slow_mover_multiplier: multiply 0.92 (Extra 8% discount on slow-moving models)

volume_tier_100_multiplier: multiply 0.92 (8% order-wide discount at 100–999 units)

volume_tier_1000_multiplier: multiply 0.85 (15% order-wide discount at 1,000+ units)

floor_standard: add 20.00 (Minimum unit price for Laptops/Chromebooks)

floor_toughbook: add 50.00 (Minimum unit price for Toughbooks)

4. Phased Execution Milestones
Phase 1: Backend Core & Database Layer
Goal: Establish SQLite connection, auto-migration runner, and repositories.

Implement Connection.php using PDO SQLite with foreign keys and PRAGMA journal_mode = WAL.

Write 001_initial_schema.sql and default_rules.sql, ensuring Connection.php initializes the database automatically on first run if pricing.db does not exist.

Build MarketResearchRepository.php with methods:

upsertResearch(array $payload): array

searchModels(string $term): array

findById(int $id): ?array

Build PricingRuleRepository.php with methods:

getAllRules(): array (keyed by rule_key)

updateRule(string $key, float $value): bool

Acceptance Criteria: Running a CLI test script creates pricing.db, seeds all default rules, and upserts a sample laptop model cleanly.

Phase 2: Deterministic Pricing Engine (PricingEngine.php)
Goal: Implement the exact order-wide and per-item B2B calculation pipeline.

Accept an order payload containing an array of line items (model_id or manual retail_baseline, qty, device_type, make, cpu_gen, screen_tier, tested [bool], has_ram [bool], has_ssd [bool], dedicated_gpu [bool], features [array]).

Calculation Order:

Step A (Order-Wide Volume Check): Sum qty across all line items in the cart first. Determine active volume multiplier (< 100 = 1.00, 100–999 = volume_tier_100_multiplier, 1000+ = volume_tier_1000_multiplier).

Step B (Base Wholesale): unit_price = retail_baseline * base_wholesale_multiplier (0.80).

Step C (Condition & Hardware): If is_barebones_baseline === 0, apply condition_untested (if untested), hardware_no_ram (if no RAM), and hardware_no_ssd (if no SSD).

Step D (Specs & Features): Apply screen_tier adjustment, dedicated_gpu adder, and +$10 per selected feature (2-in-1, x360, Touchscreen, RGB).

Step E (Sell-Through Velocity): If model sell_through_rate < str_slow_mover_threshold, apply str_slow_mover_multiplier.

Step F (Volume & Floor): Multiply by the order-wide volume multiplier, then clamp with max($floor, $unit_price).

Return structured JSON including line-by-line breakdowns, active volume tier label, grand total, and "Upsell Delta" (units needed to reach the next volume tier + estimated total savings).

Acceptance Criteria: A cart with 60 Dell Latitude 5310s and 55 Latitude 5300s (total 115 units) automatically applies the 100+ tier multiplier to both lines.

Phase 3: REST API Endpoints (/public/api)
Goal: Expose clean JSON endpoints with proper CORS headers for the Chrome Extension.

POST /api/ingest-research.php:

Validates incoming JSON (search_query, avg_sold_price, total_sold, avg_active_price, total_active).

Allows overriding metadata (device_type, make, cpu_gen, screen_tier, is_barebones_baseline).

Handles OPTIONS preflight requests for https://www.ebay.com.

GET /api/models.php?q=...: Returns matching models from market_research for UI autocomplete.

POST /api/calculate-quote.php: Passes cart JSON to PricingEngine and returns itemized quote JSON.

Acceptance Criteria: curl POST requests to ingest-research.php and calculate-quote.php return HTTP 200 with valid JSON schemas.

Phase 4: Standalone Chrome Extension (/chrome-extension)
Goal: Build a Manifest V3 Chrome extension for one-click Seller Hub scraping.

manifest.json: Request minimal permissions (activeTab, scripting, storage) and host permissions for https://www.ebay.com/sh/research* and http://localhost/*.

scripts/content-ebay-research.js:

Uses resilient label-based text extraction (avoiding brittle obfuscated CSS class names) to parse Avg sold price, Total sold, Avg active price, Total active, and the active search input value.

popup/popup.html & popup.js:

Displays scraped metrics in a clean preview card before sending.

Provides quick dropdowns for Type (Laptop/Chromebook/Toughbook), Make (Apple/Dell/HP/Lenovo/Other), Screen Size (Small/Medium/Large), and a toggle for Already Barebones/Untested Query.

Includes a settings toggle to configure the local server URL (default: http://localhost/b2b-pricing-app/public/api/ingest-research.php).

Sends payload via background.js service worker to bypass page-level mixed-content restrictions cleanly.

Acceptance Criteria: Loading unpacked extension in Chrome on an eBay Seller Hub Product Research results page displays extracted numbers in the popup and saves them to SQLite in one click.

Phase 5: B2B Quote Builder & Rules Admin UI (/public & /views)
Goal: Create a fast, keyboard- and scanner-friendly floor UI.

Quote Builder (index.php + quote-builder.js):

Model autocomplete search (auto-populates baseline price, make, type, screen size, and STR badge).

Quick toggles defaulting to warehouse standards: Untested (Checked), No RAM (Checked), No SSD (Checked), Integrated GPU (Default).

Multi-line cart table where changing any line's QTY immediately recalculates the entire order's volume tier (<100, 100+, 1000+).

Prominent "Next Tier Banner" (e.g., "Order Total: 88 units — Add 12 units to unlock 100+ Tier pricing").

Export/Copy Quote button (formats clean text/CSV table for pasting into buyer emails or WhatsApp).

Rules Manager (rules.php):

Simple table allowing instant edits to any multiplier, flat deduction, or price floor in pricing_rules.

Acceptance Criteria: End-to-end workflow works offline/locally from Chrome Extension capture -> SQLite storage -> Multi-SKU B2B quote generation -> Clipboard export.