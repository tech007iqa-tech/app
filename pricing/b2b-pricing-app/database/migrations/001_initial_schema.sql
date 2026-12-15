-- 001_initial_schema.sql
-- Standalone B2B Electronics Pricing & Market Research Schema

CREATE TABLE IF NOT EXISTS market_research (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    search_query TEXT UNIQUE NOT NULL,
    device_type TEXT NOT NULL DEFAULT 'Laptop',
    make TEXT NOT NULL DEFAULT 'Other',
    model_name TEXT NOT NULL DEFAULT '',
    cpu_gen TEXT NOT NULL DEFAULT '',
    screen_tier TEXT NOT NULL DEFAULT 'Medium',
    avg_sold_price REAL NOT NULL,
    total_sold INTEGER NOT NULL DEFAULT 0,
    avg_active_price REAL NOT NULL DEFAULT 0,
    total_active INTEGER NOT NULL DEFAULT 0,
    sell_through_rate REAL NOT NULL DEFAULT 0,
    is_barebones_baseline INTEGER NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_market_research_query ON market_research(search_query);
CREATE INDEX IF NOT EXISTS idx_market_research_model ON market_research(model_name);

CREATE TABLE IF NOT EXISTS pricing_rules (
    rule_key TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    label TEXT NOT NULL,
    operator TEXT NOT NULL,
    value REAL NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pricing_rules_category ON pricing_rules(category, sort_order);
