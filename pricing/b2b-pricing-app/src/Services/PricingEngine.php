<?php
declare(strict_types=1);

namespace PricingApp\Services;

final class PricingEngine
{
    /**
     * Calculates itemized B2B suggested prices, step-by-step math trace,
     * order-wide volume tiers, and next-tier upsell savings.
     *
     * @param array<int, array<string, mixed>> $items
     * @param array<string, array<string, mixed>> $rules Keyed by rule_key
     * @return array<string, mixed>
     */
    public function calculateOrder(array $items, array $rules): array
    {
        // Step A: Order-wide unit count & volume tier
        $totalUnits = 0;
        foreach ($items as $item) {
            $qty = isset($item['qty']) && is_numeric($item['qty']) ? max(0, (int)$item['qty']) : 1;
            $totalUnits += $qty;
        }

        $tierInfo = $this->resolveVolumeTier($totalUnits, $rules);

        $calculatedItems = [];
        $grandTotal = 0.0;
        $preVolumeSnapshots = [];

        foreach ($items as $index => $item) {
            $result = $this->calculateLineItem($item, $rules, $tierInfo);
            $calculatedItems[] = $result['line'];
            $grandTotal += $result['line']['line_total'];
            $preVolumeSnapshots[] = $result['snapshot'];
        }

        $grandTotal = round($grandTotal, 2);

        // Compute Next-Tier Upsell Delta (estimated savings on current units if next tier unlocks)
        $upsell = $this->computeUpsellDelta($totalUnits, $grandTotal, $preVolumeSnapshots, $rules, $tierInfo);

        return [
            'items' => $calculatedItems,
            'summary' => [
                'total_units' => $totalUnits,
                'active_tier_key' => $tierInfo['key'],
                'active_tier_label' => $tierInfo['label'],
                'volume_multiplier' => $tierInfo['multiplier'],
                'grand_total' => $grandTotal,
                'units_to_next_tier' => $upsell['units_to_next_tier'],
                'next_tier_label' => $upsell['next_tier_label'],
                'next_tier_multiplier' => $upsell['next_tier_multiplier'],
                'estimated_next_tier_savings' => $upsell['estimated_savings'],
            ],
        ];
    }

    /**
     * Merges unsaved preview overrides (from Settings sandbox) onto DB rules.
     *
     * @param array<string, array<string, mixed>> $baseRules
     * @param array<string, array<string, mixed>> $overrides
     * @return array<string, array<string, mixed>>
     */
    public function applyRuleOverrides(array $baseRules, array $overrides): array
    {
        $merged = $baseRules;
        foreach ($overrides as $key => $override) {
            if (!isset($merged[$key]) || !is_array($override)) {
                continue;
            }
            if (array_key_exists('value', $override) && is_numeric($override['value'])) {
                $merged[$key]['value'] = (float)$override['value'];
            }
            if (array_key_exists('is_active', $override)) {
                $merged[$key]['is_active'] = (int)(bool)$override['is_active'];
            }
        }
        return $merged;
    }

    /**
     * @param array<string, mixed> $item
     * @param array<string, array<string, mixed>> $rules
     * @param array<string, mixed> $tierInfo
     * @return array{line: array<string, mixed>, snapshot: array<string, mixed>}
     */
    private function calculateLineItem(array $item, array $rules, array $tierInfo): array
    {
        $retailBaseline = isset($item['retail_baseline']) && is_numeric($item['retail_baseline'])
            ? max(0.0, (float)$item['retail_baseline'])
            : 0.0;
        $qty = isset($item['qty']) && is_numeric($item['qty']) ? max(0, (int)$item['qty']) : 1;

        $deviceType = trim((string)($item['device_type'] ?? 'Laptop'));
        if ($deviceType === '') {
            $deviceType = 'Laptop';
        }
        $screenTier = trim((string)($item['screen_tier'] ?? 'Medium'));
        if (!in_array($screenTier, ['Small', 'Medium', 'Large'], true)) {
            $screenTier = 'Medium';
        }

        $isBarebones = !empty($item['is_barebones_baseline']);

        // Support either untested/no_ram/no_ssd booleans or tested/has_ram/has_ssd booleans
        $untested = array_key_exists('untested', $item)
            ? (bool)$item['untested']
            : (array_key_exists('tested', $item) ? !(bool)$item['tested'] : true);
        $noRam = array_key_exists('no_ram', $item)
            ? (bool)$item['no_ram']
            : (array_key_exists('has_ram', $item) ? !(bool)$item['has_ram'] : true);
        $noSsd = array_key_exists('no_ssd', $item)
            ? (bool)$item['no_ssd']
            : (array_key_exists('has_ssd', $item) ? !(bool)$item['has_ssd'] : true);
        $dedicatedGpu = !empty($item['dedicated_gpu']);

        // Normalize features list
        $features = [];
        if (isset($item['features']) && is_array($item['features'])) {
            foreach ($item['features'] as $f) {
                $features[] = strtolower(trim((string)$f));
            }
        }
        if (!empty($item['feature_touchscreen'])) {
            $features[] = 'touchscreen';
        }
        if (!empty($item['feature_2in1_x360'])) {
            $features[] = '2in1_x360';
        }
        if (!empty($item['feature_rgb'])) {
            $features[] = 'rgb';
        }
        $features = array_values(array_unique($features));

        $sellThroughRate = null;
        if (array_key_exists('sell_through_rate', $item) && $item['sell_through_rate'] !== '' && $item['sell_through_rate'] !== null && is_numeric($item['sell_through_rate'])) {
            $sellThroughRate = max(0.0, (float)$item['sell_through_rate']);
        }

        $price = $retailBaseline;
        $breakdown = [
            [
                'step' => 'Baseline',
                'rule_key' => 'retail_baseline',
                'label' => 'Retail Avg Sold Baseline',
                'effect' => '$' . number_format($price, 2),
                'running_price' => round($price, 2),
            ],
        ];

        $deductBeforeMultipliers = $this->isRuleActive($rules, 'calc_deduct_hardware_before_multipliers')
            && $this->getRuleValue($rules, 'calc_deduct_hardware_before_multipliers', 0.0) >= 1.0;

        // Steps B & C: Base Wholesale, Condition & Missing Hardware
        if ($deductBeforeMultipliers) {
            if (!$isBarebones) {
                $price = $this->applyHardwareDeductions($price, $noRam, $noSsd, $rules, $breakdown);
            }
            $price = $this->applyWholesaleMultiplier($price, $rules, $breakdown);
            if (!$isBarebones) {
                $price = $this->applyUntestedMultiplier($price, $untested, $rules, $breakdown);
            }
        } else {
            $price = $this->applyWholesaleMultiplier($price, $rules, $breakdown);
            if (!$isBarebones) {
                $price = $this->applyUntestedMultiplier($price, $untested, $rules, $breakdown);
                $price = $this->applyHardwareDeductions($price, $noRam, $noSsd, $rules, $breakdown);
            }
        }

        if ($isBarebones) {
            $breakdown[] = [
                'step' => 'Barebones',
                'rule_key' => 'is_barebones_baseline',
                'label' => 'Already Barebones Baseline (skipped Untested / RAM / SSD)',
                'effect' => 'Bypassed',
                'running_price' => round($price, 2),
            ];
        }

        // Step D: Screen Tier, Dedicated GPU, and Features
        $screenRuleKey = match ($screenTier) {
            'Small' => 'screen_small',
            'Large' => 'screen_large',
            default => 'screen_medium',
        };
        if ($this->isRuleActive($rules, $screenRuleKey)) {
            $screenDelta = $this->getRuleValue($rules, $screenRuleKey, 0.0);
            if (abs($screenDelta) > 0.0001) {
                $price += $screenDelta;
                $breakdown[] = [
                    'step' => 'Screen',
                    'rule_key' => $screenRuleKey,
                    'label' => $this->getRuleLabel($rules, $screenRuleKey, $screenTier . ' Screen'),
                    'effect' => $this->formatDollarDelta($screenDelta),
                    'running_price' => round($price, 2),
                ];
            }
        }

        if ($dedicatedGpu && $this->isRuleActive($rules, 'hardware_dedicated_gpu')) {
            $gpuDelta = $this->getRuleValue($rules, 'hardware_dedicated_gpu', 35.0);
            $price += $gpuDelta;
            $breakdown[] = [
                'step' => 'Hardware',
                'rule_key' => 'hardware_dedicated_gpu',
                'label' => $this->getRuleLabel($rules, 'hardware_dedicated_gpu', 'Dedicated GPU'),
                'effect' => $this->formatDollarDelta($gpuDelta),
                'running_price' => round($price, 2),
            ];
        }

        $featureMap = [
            'touchscreen' => 'feature_touchscreen',
            '2in1_x360' => 'feature_2in1_x360',
            '2in1' => 'feature_2in1_x360',
            'x360' => 'feature_2in1_x360',
            'rgb' => 'feature_rgb',
        ];
        $appliedFeatureKeys = [];
        foreach ($features as $feature) {
            if (!isset($featureMap[$feature])) {
                continue;
            }
            $ruleKey = $featureMap[$feature];
            if (isset($appliedFeatureKeys[$ruleKey])) {
                continue;
            }
            $appliedFeatureKeys[$ruleKey] = true;

            if ($this->isRuleActive($rules, $ruleKey)) {
                $delta = $this->getRuleValue($rules, $ruleKey, 10.0);
                $price += $delta;
                $breakdown[] = [
                    'step' => 'Feature',
                    'rule_key' => $ruleKey,
                    'label' => $this->getRuleLabel($rules, $ruleKey, ucfirst($feature)),
                    'effect' => $this->formatDollarDelta($delta),
                    'running_price' => round($price, 2),
                ];
            }
        }

        // Step E: Sell-Through Velocity (STR)
        if (
            $sellThroughRate !== null
            && $this->isRuleActive($rules, 'str_slow_mover_threshold')
            && $this->isRuleActive($rules, 'str_slow_mover_multiplier')
        ) {
            $strThreshold = $this->getRuleValue($rules, 'str_slow_mover_threshold', 15.0);
            if ($sellThroughRate < $strThreshold) {
                $strMult = $this->getRuleValue($rules, 'str_slow_mover_multiplier', 0.92);
                $price *= $strMult;
                $breakdown[] = [
                    'step' => 'Velocity',
                    'rule_key' => 'str_slow_mover_multiplier',
                    'label' => sprintf('Slow-Mover STR (%.1f%% < %.1f%%)', $sellThroughRate, $strThreshold),
                    'effect' => '×' . number_format($strMult, 2),
                    'running_price' => round($price, 2),
                ];
            }
        }

        // Save pre-volume price for accurate next-tier savings calculation
        $preVolumePrice = $price;

        // Step F: Order-Wide Volume Multiplier
        if (abs($tierInfo['multiplier'] - 1.0) > 0.0001) {
            $price *= $tierInfo['multiplier'];
            $breakdown[] = [
                'step' => 'Volume',
                'rule_key' => $tierInfo['rule_key'],
                'label' => $tierInfo['label'],
                'effect' => '×' . number_format($tierInfo['multiplier'], 2),
                'running_price' => round($price, 2),
            ];
        }

        // Step F (cont.): Price Floor Clamp
        $floorKey = (strcasecmp($deviceType, 'Toughbook') === 0) ? 'floor_toughbook' : 'floor_standard';
        $floorVal = null;
        $floorApplied = false;
        if ($this->isRuleActive($rules, $floorKey)) {
            $floorVal = $this->getRuleValue($rules, $floorKey, $floorKey === 'floor_toughbook' ? 50.0 : 20.0);
            if ($price < $floorVal) {
                $price = $floorVal;
                $floorApplied = true;
                $breakdown[] = [
                    'step' => 'Floor',
                    'rule_key' => $floorKey,
                    'label' => $this->getRuleLabel($rules, $floorKey, 'Minimum Floor'),
                    'effect' => 'Min $' . number_format($floorVal, 2),
                    'running_price' => round($price, 2),
                ];
            }
        }

        $unitPrice = round(max(0.0, $price), 2);
        $lineTotal = round($unitPrice * $qty, 2);

        return [
            'line' => [
                'row_id' => $item['row_id'] ?? null,
                'model_name' => (string)($item['model_name'] ?? $item['search_query'] ?? ''),
                'retail_baseline' => round($retailBaseline, 2),
                'qty' => $qty,
                'device_type' => $deviceType,
                'screen_tier' => $screenTier,
                'sell_through_rate' => $sellThroughRate,
                'is_barebones_baseline' => $isBarebones,
                'unit_price' => $unitPrice,
                'line_total' => $lineTotal,
                'floor_applied' => $floorApplied,
                'breakdown' => $breakdown,
            ],
            'snapshot' => [
                'pre_volume_price' => $preVolumePrice,
                'floor_val' => $floorVal,
                'qty' => $qty,
            ],
        ];
    }

    private function applyWholesaleMultiplier(float $price, array $rules, array &$breakdown): float
    {
        if (!$this->isRuleActive($rules, 'base_wholesale_multiplier')) {
            return $price;
        }
        $mult = $this->getRuleValue($rules, 'base_wholesale_multiplier', 0.80);
        $price *= $mult;
        $breakdown[] = [
            'step' => 'Base',
            'rule_key' => 'base_wholesale_multiplier',
            'label' => $this->getRuleLabel($rules, 'base_wholesale_multiplier', 'Base Wholesale'),
            'effect' => '×' . number_format($mult, 2),
            'running_price' => round($price, 2),
        ];
        return $price;
    }

    private function applyUntestedMultiplier(float $price, bool $untested, array $rules, array &$breakdown): float
    {
        if (!$untested || !$this->isRuleActive($rules, 'condition_untested')) {
            return $price;
        }
        $mult = $this->getRuleValue($rules, 'condition_untested', 0.75);
        $price *= $mult;
        $breakdown[] = [
            'step' => 'Condition',
            'rule_key' => 'condition_untested',
            'label' => $this->getRuleLabel($rules, 'condition_untested', 'Untested Multiplier'),
            'effect' => '×' . number_format($mult, 2),
            'running_price' => round($price, 2),
        ];
        return $price;
    }

    private function applyHardwareDeductions(float $price, bool $noRam, bool $noSsd, array $rules, array &$breakdown): float
    {
        if ($noRam && $this->isRuleActive($rules, 'hardware_no_ram')) {
            $delta = $this->getRuleValue($rules, 'hardware_no_ram', -15.0);
            $price += $delta;
            $breakdown[] = [
                'step' => 'Hardware',
                'rule_key' => 'hardware_no_ram',
                'label' => $this->getRuleLabel($rules, 'hardware_no_ram', 'No RAM'),
                'effect' => $this->formatDollarDelta($delta),
                'running_price' => round($price, 2),
            ];
        }

        if ($noSsd && $this->isRuleActive($rules, 'hardware_no_ssd')) {
            $delta = $this->getRuleValue($rules, 'hardware_no_ssd', -15.0);
            $price += $delta;
            $breakdown[] = [
                'step' => 'Hardware',
                'rule_key' => 'hardware_no_ssd',
                'label' => $this->getRuleLabel($rules, 'hardware_no_ssd', 'No SSD'),
                'effect' => $this->formatDollarDelta($delta),
                'running_price' => round($price, 2),
            ];
        }

        return $price;
    }

    /**
     * @param array<string, array<string, mixed>> $rules
     * @return array<string, mixed>
     */
    private function resolveVolumeTier(int $totalUnits, array $rules): array
    {
        $tier2Threshold = max(1, (int)round($this->getRuleValue($rules, 'volume_tier_100_threshold', 100.0)));
        $tier3Threshold = max($tier2Threshold + 1, (int)round($this->getRuleValue($rules, 'volume_tier_1000_threshold', 1000.0)));

        $tier2Active = $this->isRuleActive($rules, 'volume_tier_100_multiplier');
        $tier3Active = $this->isRuleActive($rules, 'volume_tier_1000_multiplier');

        if ($tier3Active && $totalUnits >= $tier3Threshold) {
            return [
                'key' => 'tier_3',
                'rule_key' => 'volume_tier_1000_multiplier',
                'label' => number_format($tier3Threshold) . '+ Units (Tier 3)',
                'multiplier' => $this->getRuleValue($rules, 'volume_tier_1000_multiplier', 0.85),
                'tier2_threshold' => $tier2Threshold,
                'tier3_threshold' => $tier3Threshold,
            ];
        }

        if ($tier2Active && $totalUnits >= $tier2Threshold) {
            return [
                'key' => 'tier_2',
                'rule_key' => 'volume_tier_100_multiplier',
                'label' => number_format($tier2Threshold) . '–' . number_format($tier3Threshold - 1) . ' Units (Tier 2)',
                'multiplier' => $this->getRuleValue($rules, 'volume_tier_100_multiplier', 0.92),
                'tier2_threshold' => $tier2Threshold,
                'tier3_threshold' => $tier3Threshold,
            ];
        }

        return [
            'key' => 'tier_1',
            'rule_key' => 'base_wholesale_multiplier',
            'label' => '< ' . number_format($tier2Threshold) . ' Units (Standard)',
            'multiplier' => 1.0,
            'tier2_threshold' => $tier2Threshold,
            'tier3_threshold' => $tier3Threshold,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $snapshots
     * @param array<string, array<string, mixed>> $rules
     * @param array<string, mixed> $tierInfo
     * @return array<string, mixed>
     */
    private function computeUpsellDelta(
        int $totalUnits,
        float $currentGrandTotal,
        array $snapshots,
        array $rules,
        array $tierInfo
    ): array {
        $nextThreshold = null;
        $nextMultiplier = null;
        $nextLabel = null;

        if ($tierInfo['key'] === 'tier_1' && $this->isRuleActive($rules, 'volume_tier_100_multiplier')) {
            $nextThreshold = (int)$tierInfo['tier2_threshold'];
            $nextMultiplier = $this->getRuleValue($rules, 'volume_tier_100_multiplier', 0.92);
            $nextLabel = number_format($nextThreshold) . '+ Tier';
        } elseif ($tierInfo['key'] === 'tier_2' && $this->isRuleActive($rules, 'volume_tier_1000_multiplier')) {
            $nextThreshold = (int)$tierInfo['tier3_threshold'];
            $nextMultiplier = $this->getRuleValue($rules, 'volume_tier_1000_multiplier', 0.85);
            $nextLabel = number_format($nextThreshold) . '+ Tier';
        }

        if ($nextThreshold === null || $nextMultiplier === null) {
            return [
                'units_to_next_tier' => 0,
                'next_tier_label' => null,
                'next_tier_multiplier' => null,
                'estimated_savings' => 0.0,
            ];
        }

        $projectedTotal = 0.0;
        foreach ($snapshots as $snap) {
            $p = $snap['pre_volume_price'] * $nextMultiplier;
            if ($snap['floor_val'] !== null && $p < $snap['floor_val']) {
                $p = $snap['floor_val'];
            }
            $unit = round(max(0.0, $p), 2);
            $projectedTotal += round($unit * $snap['qty'], 2);
        }

        $savings = max(0.0, round($currentGrandTotal - $projectedTotal, 2));

        return [
            'units_to_next_tier' => max(0, $nextThreshold - $totalUnits),
            'next_tier_label' => $nextLabel,
            'next_tier_multiplier' => $nextMultiplier,
            'estimated_savings' => $savings,
        ];
    }

    private function isRuleActive(array $rules, string $key): bool
    {
        return isset($rules[$key]) && (int)$rules[$key]['is_active'] === 1;
    }

    private function getRuleValue(array $rules, string $key, float $fallback): float
    {
        return isset($rules[$key]) ? (float)$rules[$key]['value'] : $fallback;
    }

    private function getRuleLabel(array $rules, string $key, string $fallback): string
    {
        return isset($rules[$key]['label']) && $rules[$key]['label'] !== ''
            ? (string)$rules[$key]['label']
            : $fallback;
    }

    private function formatDollarDelta(float $delta): string
    {
        $sign = $delta >= 0 ? '+' : '-';
        return $sign . '$' . number_format(abs($delta), 2);
    }
}
