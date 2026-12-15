# Project Roadmap: Modular B2B Barebones Electronics Pricing & Market Research System

## 1. Architectural Vision & Design Principles
Build a decoupled, lightweight, zero-framework-bloat warehouse pricing tool consisting of two independent entities that communicate over a strict JSON REST contract:

1. **`/chrome-extension` (Manifest V3):** A standalone browser extension that extracts live market metrics (Avg Sold, Total Sold, Avg Active, Total Active, Sell-Through Rate) from eBay Seller Hub Product Research (Terapeak) and pushes payloads to the backend.
2. **`/b2b-pricing-app` (PHP 8.2+ & SQLite3):** A modular, portable web application (USB/local-server friendly) that stores market baselines, applies configurable barebones/condition deductions and order-wide volume tiers, and generates B2B quotes.

### Core Engineering Rules for the Agent
- **Strict Separation of Concerns:** Keep SQL queries inside `/src/Repositories`, business/pricing math inside `/src/Services`, HTTP request/response handling inside `/public/api`, and UI templates inside `/views`. Never mix SQL or business math directly into HTML templates.
- **Database Integrity:** Use SQLite3 with `PDO`, prepared statements (`PDO::PARAM_*`), `WAL` mode enabled for concurrent reads/writes, and explicit migrations in `/database/migrations`.
- **Configurable Rules:** All deduction amounts, multipliers, volume thresholds, and price floors must live in the `pricing_rules` database table—never hardcoded in business logic.
- **Security & Portability:** No external Node/Composer build steps required at runtime. Vanilla JS (ES6+) on the frontend, native PHP 8+ on the backend, and relative paths throughout.

---

## 2. Target Directory Structure

```text
/project-root
├── ROADMAP.md
├── chrome-extension/                 # Standalone Chrome Extension (Manifest V3)
│   ├── manifest.json
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── scripts/
│   │   ├── content-ebay-research.js  # DOM parser for eBay Seller Hub Product Research
│   │   └── background.js             # Service worker handling API POST & badge notifications
│   ├── utils/
│   │   └── storage.js                # Chrome storage wrapper for configurable API endpoint URL
│   └── icons/
│       └── icon-128.png
│
└── b2b-pricing-app/                  # Modular PHP + SQLite Backend & Quote UI
    ├── config/
    │   └── app.php                   # DB path, allowed CORS origins, default currency
    ├── database/
    │   ├── migrations/
    │   │   └── 001_initial_schema.sql
    │   └── seeds/
    │       └── default_rules.sql
    ├── public/                       # Web root
    │   ├── index.php                 # Main B2B Quote Builder UI entry point
    │   ├── rules.php                 # Admin UI to tweak deductions & volume tiers
    │   ├── api/
    │   │   ├── ingest-research.php   # POST endpoint receiving data from Chrome Extension
    │   │   ├── models.php            # GET endpoint for autocomplete/model lookup
    │   │   └── calculate-quote.php   # POST endpoint returning live itemized quote JSON
    │   └── assets/
    │       ├── css/
    │       │   └── app.css
    │       └── js/
    │           ├── quote-builder.js  # Reactive cart & "What-If" tier banner logic
    │           └── api-client.js     # Fetch wrapper for backend endpoints
    ├── src/
    │   ├── Database/
    │   │   └── Connection.php        # Singleton PDO SQLite connection + auto-migration runner
    │   ├── Repositories/
    │   │   ├── MarketResearchRepository.php
    │   │   └── PricingRuleRepository.php
    │   └── Services/
    │       ├── PricingEngine.php     # Pure, deterministic B2B pricing math engine
    │       └── SellThroughAnalyzer.php
    └── views/
        ├── layouts/
        │   └── main.php
        └── partials/
            ├── quote-form.php
            └── quote-summary.php