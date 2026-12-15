<?php
declare(strict_types=1);

namespace PricingApp\Services;

use InvalidArgumentException;

final class ResearchParser
{
    /**
     * Parses raw pasted text from the Chrome Extension (JSON), a spreadsheet (TSV),
     * or labeled Seller Hub text into a list of normalized research payloads.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $rawText): array
    {
        $trimmed = trim($rawText);
        if ($trimmed === '') {
            throw new InvalidArgumentException('Paste input is empty.');
        }

        // 1. JSON object or JSON array
        if ($trimmed[0] === '{' || $trimmed[0] === '[') {
            $decoded = json_decode($trimmed, true);
            if (is_array($decoded)) {
                return $this->normalizeJsonPayload($decoded);
            }
        }

        // 2. Tab-separated rows (TSV) — single or multi-line
        if (str_contains($trimmed, "\t")) {
            $rows = $this->parseTsv($trimmed);
            if (count($rows) > 0) {
                return $rows;
            }
        }

        // 3. Key-value / labeled text fallback (e.g. copied Seller Hub metrics)
        $kv = $this->parseKeyValueText($trimmed);
        if ($kv !== null) {
            return [$kv];
        }

        throw new InvalidArgumentException(
            'Could not parse pasted data. Paste Chrome Extension JSON or a tab-separated row (Model [TAB] Avg Sold [TAB] Total Sold [TAB] Avg Active [TAB] Total Active).'
        );
    }

    /**
     * @param array<string|int, mixed> $decoded
     * @return array<int, array<string, mixed>>
     */
    private function normalizeJsonPayload(array $decoded): array
    {
        // Single associative object vs list of objects (PHP 8.0+ compatible)
        $list = $this->isListArray($decoded) ? $decoded : [$decoded];
        $results = [];

        foreach ($list as $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $query = trim((string)($entry['search_query'] ?? $entry['model_name'] ?? $entry['query'] ?? ''));
            $avgSold = $this->parseNumber($entry['avg_sold_price'] ?? $entry['avg_sold'] ?? $entry['retail_baseline'] ?? null);

            if ($query === '' || $avgSold === null) {
                continue;
            }

            $totalSold = (int)($this->parseNumber($entry['total_sold'] ?? null) ?? 0);
            $avgActive = $this->parseNumber($entry['avg_active_price'] ?? $entry['avg_active'] ?? null) ?? 0.0;
            $totalActive = (int)($this->parseNumber($entry['total_active'] ?? null) ?? 0);
            $str = $this->parseNumber($entry['sell_through_rate'] ?? $entry['str'] ?? null);

            if ($str === null && $totalSold > 0 && $totalActive > 0) {
                $str = round(($totalSold / ($totalSold + $totalActive)) * 100, 2);
            }

            $record = [
                'search_query' => $query,
                'model_name' => trim((string)($entry['model_name'] ?? $query)),
                'device_type' => $this->normalizeDeviceType((string)($entry['device_type'] ?? ''), $query),
                'make' => $this->normalizeMake((string)($entry['make'] ?? ''), $query),
                'cpu_gen' => trim((string)($entry['cpu_gen'] ?? $this->detectCpuGen($query))),
                'screen_tier' => $this->normalizeScreenTier((string)($entry['screen_tier'] ?? 'Medium')),
                'avg_sold_price' => round($avgSold, 2),
                'total_sold' => max(0, $totalSold),
                'avg_active_price' => round(max(0.0, $avgActive), 2),
                'total_active' => max(0, $totalActive),
                'sell_through_rate' => $str !== null ? round(max(0.0, min(100.0, $str)), 2) : null,
                'is_barebones_baseline' => $this->parseBool($entry['is_barebones_baseline'] ?? $entry['barebones'] ?? false) ? 1 : 0,
            ];

            // Preserve optional Quick Price configuration from extension JSON so pasted rows match 1:1
            if (array_key_exists('qty', $entry) && is_numeric($entry['qty'])) {
                $record['qty'] = max(1, (int)$entry['qty']);
            }
            foreach (['untested', 'no_ram', 'no_ssd', 'dedicated_gpu', 'feature_touchscreen', 'feature_2in1_x360', 'feature_rgb'] as $boolKey) {
                if (array_key_exists($boolKey, $entry)) {
                    $record[$boolKey] = $this->parseBool($entry[$boolKey]);
                }
            }

            $results[] = $record;
        }

        if (count($results) === 0) {
            throw new InvalidArgumentException('JSON payload must include at least "search_query" and "avg_sold_price".');
        }

        return $results;
    }

    /**
     * Parses TSV lines:
     * Col 0: search_query
     * Col 1: avg_sold_price
     * Col 2: total_sold (optional)
     * Col 3: avg_active_price (optional)
     * Col 4: total_active (optional)
     * Col 5: sell_through_rate (optional)
     * Col 6: device_type (optional)
     * Col 7: make (optional)
     * Col 8: screen_tier (optional)
     * Col 9: is_barebones_baseline (optional)
     *
     * @return array<int, array<string, mixed>>
     */
    private function parseTsv(string $text): array
    {
        $lines = preg_split('/\r\n|\r|\n/', $text) ?: [];
        $results = [];

        foreach ($lines as $idx => $line) {
            $line = trim($line);
            if ($line === '') {
                continue;
            }
            $cols = array_map('trim', explode("\t", $line));
            if (count($cols) < 2) {
                continue;
            }

            $query = $cols[0];
            $avgSold = $this->parseNumber($cols[1]);

            // Skip header rows (e.g. "Model / Query	Avg Sold...")
            if ($avgSold === null) {
                if ($idx === 0) {
                    continue;
                }
                continue;
            }
            if ($query === '') {
                continue;
            }

            $totalSold = isset($cols[2]) ? (int)($this->parseNumber($cols[2]) ?? 0) : 0;
            $avgActive = isset($cols[3]) ? ($this->parseNumber($cols[3]) ?? 0.0) : 0.0;
            $totalActive = isset($cols[4]) ? (int)($this->parseNumber($cols[4]) ?? 0) : 0;
            $str = isset($cols[5]) && $cols[5] !== '' ? $this->parseNumber($cols[5]) : null;

            if ($str === null && $totalSold > 0 && $totalActive > 0) {
                $str = round(($totalSold / ($totalSold + $totalActive)) * 100, 2);
            }

            $deviceType = $this->normalizeDeviceType($cols[6] ?? '', $query);
            $make = $this->normalizeMake($cols[7] ?? '', $query);
            $screenTier = $this->normalizeScreenTier($cols[8] ?? 'Medium');
            $barebones = isset($cols[9]) ? $this->parseBool($cols[9]) : false;

            $results[] = [
                'search_query' => $query,
                'model_name' => $query,
                'device_type' => $deviceType,
                'make' => $make,
                'cpu_gen' => $this->detectCpuGen($query),
                'screen_tier' => $screenTier,
                'avg_sold_price' => round($avgSold, 2),
                'total_sold' => max(0, $totalSold),
                'avg_active_price' => round(max(0.0, $avgActive), 2),
                'total_active' => max(0, $totalActive),
                'sell_through_rate' => $str !== null ? round(max(0.0, min(100.0, $str)), 2) : null,
                'is_barebones_baseline' => $barebones ? 1 : 0,
            ];
        }

        return $results;
    }

    /**
     * Fallback parser for labeled key-value text snippets.
     *
     * @return array<string, mixed>|null
     */
    private function parseKeyValueText(string $text): ?array
    {
        $query = null;
        $avgSold = null;
        $totalSold = 0;
        $avgActive = 0.0;
        $totalActive = 0;
        $str = null;

        if (preg_match('/(?:search[_\s]*query|query|model)\s*[:=]\s*(.+)/i', $text, $m)) {
            $query = trim($m[1]);
        }
        if (preg_match('/avg(?:\.|erage)?\s*sold(?:\s*price)?\s*[:=]?\s*\$?\s*([\d,]+(?:\.\d+)?)/i', $text, $m)) {
            $avgSold = $this->parseNumber($m[1]);
        }
        if (preg_match('/total\s*sold\s*[:=]?\s*([\d,]+)/i', $text, $m)) {
            $totalSold = (int)($this->parseNumber($m[1]) ?? 0);
        }
        if (preg_match('/avg(?:\.|erage)?\s*active(?:\s*price)?\s*[:=]?\s*\$?\s*([\d,]+(?:\.\d+)?)/i', $text, $m)) {
            $avgActive = $this->parseNumber($m[1]) ?? 0.0;
        }
        if (preg_match('/total\s*active\s*[:=]?\s*([\d,]+)/i', $text, $m)) {
            $totalActive = (int)($this->parseNumber($m[1]) ?? 0);
        }
        if (preg_match('/(?:sell[\s-]*through(?:\s*rate)?|str)\s*[:=]?\s*([\d.]+)\s*%?/i', $text, $m)) {
            $str = $this->parseNumber($m[1]);
        }

        if ($query === null || $query === '' || $avgSold === null) {
            return null;
        }

        if ($str === null && ($totalSold + $totalActive) > 0) {
            $str = round(($totalSold / ($totalSold + $totalActive)) * 100, 2);
        }

        return [
            'search_query' => $query,
            'model_name' => $query,
            'device_type' => $this->normalizeDeviceType('', $query),
            'make' => $this->normalizeMake('', $query),
            'cpu_gen' => $this->detectCpuGen($query),
            'screen_tier' => 'Medium',
            'avg_sold_price' => round($avgSold, 2),
            'total_sold' => max(0, $totalSold),
            'avg_active_price' => round(max(0.0, $avgActive), 2),
            'total_active' => max(0, $totalActive),
            'sell_through_rate' => $str !== null ? round(max(0.0, min(100.0, $str)), 2) : null,
            'is_barebones_baseline' => 0,
        ];
    }

    /**
     * PHP 8.0-compatible equivalent of array_is_list().
     *
     * @param array<mixed> $arr
     */
    private function isListArray(array $arr): bool
    {
        if (function_exists('array_is_list')) {
            return array_is_list($arr);
        }
        if ($arr === []) {
            return true;
        }
        return array_keys($arr) === range(0, count($arr) - 1);
    }

    private function parseNumber(mixed $val): ?float
    {
        if ($val === null || $val === '') {
            return null;
        }
        if (is_int($val) || is_float($val)) {
            return (float)$val;
        }
        $clean = str_replace(['$', ',', '%', ' '], '', trim((string)$val));
        if ($clean === '' || !is_numeric($clean)) {
            return null;
        }
        return (float)$clean;
    }

    private function parseBool(mixed $val): bool
    {
        if (is_bool($val)) {
            return $val;
        }
        if (is_int($val) || is_float($val)) {
            return (float)$val > 0;
        }
        $s = strtolower(trim((string)$val));
        return in_array($s, ['1', 'true', 'yes', 'y', 'barebones'], true);
    }

    private function normalizeDeviceType(string $raw, string $query): string
    {
        $raw = strtolower(trim($raw));
        if ($raw === 'chromebook') return 'Chromebook';
        if ($raw === 'toughbook') return 'Toughbook';
        if ($raw === 'laptop') return 'Laptop';

        $q = strtolower($query);
        if (str_contains($q, 'toughbook') || str_contains($q, 'cf-') || str_contains($q, 'fz-')) {
            return 'Toughbook';
        }
        if (str_contains($q, 'chromebook')) {
            return 'Chromebook';
        }
        return 'Laptop';
    }

    private function normalizeMake(string $raw, string $query): string
    {
        $map = [
            'apple' => 'Apple',
            'dell' => 'Dell',
            'hp' => 'HP',
            'lenovo' => 'Lenovo',
            'other' => 'Other',
        ];
        $r = strtolower(trim($raw));
        if (isset($map[$r])) {
            return $map[$r];
        }

        $q = strtolower($query);
        if (str_contains($q, 'apple') || str_contains($q, 'macbook')) return 'Apple';
        if (str_contains($q, 'dell') || str_contains($q, 'latitude') || str_contains($q, 'precision') || str_contains($q, 'xps')) return 'Dell';
        if (preg_match('/\bhp\b/', $q) || str_contains($q, 'probook') || str_contains($q, 'elitebook') || str_contains($q, 'zbook')) return 'HP';
        if (str_contains($q, 'lenovo') || str_contains($q, 'thinkpad') || str_contains($q, 'ideapad')) return 'Lenovo';
        return 'Other';
    }

    private function normalizeScreenTier(string $raw): string
    {
        $r = strtolower(trim($raw));
        if (str_starts_with($r, 's')) return 'Small';
        if (str_starts_with($r, 'l')) return 'Large';
        return 'Medium';
    }

    private function detectCpuGen(string $query): string
    {
        if (preg_match('/\b(i[3579]\s*\d{1,2}(?:th|st|nd|rd)?(?:\s*gen)?|ryzen\s*[3579]\s*\d{3,4}[a-z]*|m[1234]\s*(?:pro|max)?)\b/i', $query, $m)) {
            return trim($m[1]);
        }
        return '';
    }
}
