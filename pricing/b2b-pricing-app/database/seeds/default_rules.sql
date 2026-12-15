-- default_rules.sql
-- Tunable B2B pricing rules seeded automatically on first run or reset

INSERT OR REPLACE INTO pricing_rules (rule_key, category, label, operator, value, sort_order, description, is_active) VALUES
('base_wholesale_multiplier', 'base', 'Base Wholesale Multiplier', 'multiply', 0.80, 10, '20% below retail baseline for orders under Tier 2 volume', 1),

('condition_untested', 'condition', 'Untested Multiplier (Good Screen)', 'multiply', 0.75, 20, '25% reduction when unit is untested with verified good screen', 1),

('hardware_no_ram', 'hardware', 'Missing RAM Deduction', 'add', -15.00, 30, 'Flat dollar deduction when RAM is removed/missing', 1),
('hardware_no_ssd', 'hardware', 'Missing SSD Deduction', 'add', -15.00, 31, 'Flat dollar deduction when SSD/storage is removed/missing', 1),
('hardware_dedicated_gpu', 'hardware', 'Dedicated GPU Adder', 'add', 35.00, 32, 'Flat dollar adder for discrete/dedicated graphics', 1),

('screen_small', 'screen', 'Small Screen (11"–13")', 'add', -10.00, 40, 'Adjustment for compact 11" to 13" screens', 1),
('screen_medium', 'screen', 'Medium Screen (14"–15")', 'add', 0.00, 41, 'Baseline adjustment for standard 14" to 15" screens', 1),
('screen_large', 'screen', 'Large Screen (16"+)', 'add', 15.00, 42, 'Adjustment for 16" and larger screens', 1),

('feature_touchscreen', 'feature', 'Touchscreen', 'add', 10.00, 50, 'Adder for touchscreen display', 1),
('feature_2in1_x360', 'feature', '2-in-1 / x360 Hinge', 'add', 10.00, 51, 'Adder for convertible 2-in-1 / x360 chassis', 1),
('feature_rgb', 'feature', 'Premium', 'add', 10.00, 52, 'Adder for premium build / high-end chassis', 1),

('str_slow_mover_threshold', 'velocity', 'Slow-Mover STR Threshold (%)', 'setting', 15.00, 60, 'Trigger slow-mover discount when Sell-Through Rate is below this %', 1),
('str_slow_mover_multiplier', 'velocity', 'Slow-Mover Multiplier', 'multiply', 0.92, 61, 'Extra 8% discount applied when STR is below threshold', 1),

('volume_tier_100_threshold', 'volume', 'Tier 2 Unit Threshold', 'setting', 100.00, 70, 'Minimum total order units to unlock Tier 2 discount', 1),
('volume_tier_100_multiplier', 'volume', 'Tier 2 Order Multiplier', 'multiply', 0.92, 71, '8% order-wide discount at Tier 2 volume (100–999 units)', 1),
('volume_tier_1000_threshold', 'volume', 'Tier 3 Unit Threshold', 'setting', 1000.00, 72, 'Minimum total order units to unlock Tier 3 discount', 1),
('volume_tier_1000_multiplier', 'volume', 'Tier 3 Order Multiplier', 'multiply', 0.85, 73, '15% order-wide discount at Tier 3 volume (1,000+ units)', 1),

('floor_standard', 'floor', 'Standard Floor (Laptop / Chromebook)', 'add', 20.00, 80, 'Minimum suggested unit price for standard laptops and Chromebooks', 1),
('floor_toughbook', 'floor', 'Toughbook Floor', 'add', 50.00, 81, 'Minimum suggested unit price for Panasonic Toughbooks / rugged units', 1),

('calc_deduct_hardware_before_multipliers', 'formula', 'Deduct RAM/SSD Before Multipliers', 'setting', 0.00, 90, '0 = Multiply wholesale/untested first, then deduct RAM/SSD (default). 1 = Deduct RAM/SSD before multipliers.', 1);
