<?php
declare(strict_types=1);

namespace PricingApp\Repositories;

use PDO;
use PricingApp\Database\Connection;
use InvalidArgumentException;

final class MarketResearchRepository
{
    private const STALE_DAYS = 30;
    private PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo ?? Connection::getPdo();
    }

    /**
     * Upserts a market research baseline keyed by unique search_query.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function upsertResearch(array $payload): array
    {
        $data = $this->normalizePayload($payload);

        $stmt = $this->pdo->prepare(
            'INSERT INTO market_research (
                search_query, device_type, make, model_name, cpu_gen, screen_tier,
                avg_sold_price, total_sold, avg_active_price, total_active,
                sell_through_rate, is_barebones_baseline, updated_at
            ) VALUES (
                :search_query, :device_type, :make, :model_name, :cpu_gen, :screen_tier,
                :avg_sold_price, :total_sold, :avg_active_price, :total_active,
                :sell_through_rate, :is_barebones_baseline, CURRENT_TIMESTAMP
            )
            ON CONFLICT(search_query) DO UPDATE SET
                device_type = excluded.device_type,
                make = excluded.make,
                model_name = excluded.model_name,
                cpu_gen = excluded.cpu_gen,
                screen_tier = excluded.screen_tier,
                avg_sold_price = excluded.avg_sold_price,
                total_sold = excluded.total_sold,
                avg_active_price = excluded.avg_active_price,
                total_active = excluded.total_active,
                sell_through_rate = excluded.sell_through_rate,
                is_barebones_baseline = excluded.is_barebones_baseline,
                updated_at = CURRENT_TIMESTAMP'
        );

        $stmt->bindValue(':search_query', $data['search_query'], PDO::PARAM_STR);
        $stmt->bindValue(':device_type', $data['device_type'], PDO::PARAM_STR);
        $stmt->bindValue(':make', $data['make'], PDO::PARAM_STR);
        $stmt->bindValue(':model_name', $data['model_name'], PDO::PARAM_STR);
        $stmt->bindValue(':cpu_gen', $data['cpu_gen'], PDO::PARAM_STR);
        $stmt->bindValue(':screen_tier', $data['screen_tier'], PDO::PARAM_STR);
        $stmt->bindValue(':avg_sold_price', $data['avg_sold_price']);
        $stmt->bindValue(':total_sold', $data['total_sold'], PDO::PARAM_INT);
        $stmt->bindValue(':avg_active_price', $data['avg_active_price']);
        $stmt->bindValue(':total_active', $data['total_active'], PDO::PARAM_INT);
        $stmt->bindValue(':sell_through_rate', $data['sell_through_rate']);
        $stmt->bindValue(':is_barebones_baseline', $data['is_barebones_baseline'], PDO::PARAM_INT);
        $stmt->execute();

        $saved = $this->findByQuery($data['search_query']);
        return $saved ?? $data;
    }

    /**
     * Updates an existing research row by its numeric ID.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>|null
     */
    public function updateById(int $id, array $payload): ?array
    {
        $existing = $this->findById($id);
        if ($existing === null) {
            return null;
        }

        $data = $this->normalizePayload(array_merge($existing, $payload));

        $stmt = $this->pdo->prepare(
            'UPDATE market_research
             SET search_query = :search_query,
                 device_type = :device_type,
                 make = :make,
                 model_name = :model_name,
                 cpu_gen = :cpu_gen,
                 screen_tier = :screen_tier,
                 avg_sold_price = :avg_sold_price,
                 total_sold = :total_sold,
                 avg_active_price = :avg_active_price,
                 total_active = :total_active,
                 sell_through_rate = :sell_through_rate,
                 is_barebones_baseline = :is_barebones_baseline,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = :id'
        );

        $stmt->bindValue(':id', $id, PDO::PARAM_INT);
        $stmt->bindValue(':search_query', $data['search_query'], PDO::PARAM_STR);
        $stmt->bindValue(':device_type', $data['device_type'], PDO::PARAM_STR);
        $stmt->bindValue(':make', $data['make'], PDO::PARAM_STR);
        $stmt->bindValue(':model_name', $data['model_name'], PDO::PARAM_STR);
        $stmt->bindValue(':cpu_gen', $data['cpu_gen'], PDO::PARAM_STR);
        $stmt->bindValue(':screen_tier', $data['screen_tier'], PDO::PARAM_STR);
        $stmt->bindValue(':avg_sold_price', $data['avg_sold_price']);
        $stmt->bindValue(':total_sold', $data['total_sold'], PDO::PARAM_INT);
        $stmt->bindValue(':avg_active_price', $data['avg_active_price']);
        $stmt->bindValue(':total_active', $data['total_active'], PDO::PARAM_INT);
        $stmt->bindValue(':sell_through_rate', $data['sell_through_rate']);
        $stmt->bindValue(':is_barebones_baseline', $data['is_barebones_baseline'], PDO::PARAM_INT);
        $stmt->execute();

        return $this->findById($id);
    }

    /**
     * Searches saved baselines for grid autocomplete.
     *
     * @return array<int, array<string, mixed>>
     */
    public function searchModels(string $term, int $limit = 12): array
    {
        $term = trim($term);
        $limit = max(1, min(50, $limit));

        if ($term === '') {
            $stmt = $this->pdo->prepare(
                'SELECT * FROM market_research ORDER BY updated_at DESC, id DESC LIMIT :limit'
            );
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->execute();
            return array_map([$this, 'formatRow'], $stmt->fetchAll());
        }

        $like = '%' . $term . '%';
        $stmt = $this->pdo->prepare(
            'SELECT * FROM market_research
             WHERE search_query LIKE :q1
                OR model_name LIKE :q2
                OR make LIKE :q3
                OR cpu_gen LIKE :q4
             ORDER BY
                CASE WHEN search_query LIKE :prefix THEN 0 ELSE 1 END,
                updated_at DESC,
                id DESC
             LIMIT :limit'
        );
        $stmt->bindValue(':q1', $like, PDO::PARAM_STR);
        $stmt->bindValue(':q2', $like, PDO::PARAM_STR);
        $stmt->bindValue(':q3', $like, PDO::PARAM_STR);
        $stmt->bindValue(':q4', $like, PDO::PARAM_STR);
        $stmt->bindValue(':prefix', $term . '%', PDO::PARAM_STR);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();

        return array_map([$this, 'formatRow'], $stmt->fetchAll());
    }

    /**
     * Returns all saved market research baselines, optionally filtered.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getAll(string $search = ''): array
    {
        $search = trim($search);
        if ($search === '') {
            $stmt = $this->pdo->query(
                'SELECT * FROM market_research ORDER BY updated_at DESC, id DESC'
            );
            return array_map([$this, 'formatRow'], $stmt->fetchAll());
        }

        return $this->searchModels($search, 250);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findById(int $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM market_research WHERE id = :id LIMIT 1');
        $stmt->bindValue(':id', $id, PDO::PARAM_INT);
        $stmt->execute();
        $row = $stmt->fetch();
        return $row ? $this->formatRow($row) : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findByQuery(string $searchQuery): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM market_research WHERE search_query = :q LIMIT 1');
        $stmt->bindValue(':q', trim($searchQuery), PDO::PARAM_STR);
        $stmt->execute();
        $row = $stmt->fetch();
        return $row ? $this->formatRow($row) : null;
    }

    public function deleteById(int $id): bool
    {
        $stmt = $this->pdo->prepare('DELETE FROM market_research WHERE id = :id');
        $stmt->bindValue(':id', $id, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->rowCount() > 0;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function normalizePayload(array $payload): array
    {
        $searchQuery = trim((string)($payload['search_query'] ?? $payload['model_name'] ?? ''));
        if ($searchQuery === '') {
            throw new InvalidArgumentException('search_query is required.');
        }

        if (!isset($payload['avg_sold_price']) || !is_numeric($payload['avg_sold_price'])) {
            throw new InvalidArgumentException('avg_sold_price must be a valid number.');
        }

        $avgSold = round(max(0.0, (float)$payload['avg_sold_price']), 2);
        $totalSold = isset($payload['total_sold']) && is_numeric($payload['total_sold'])
            ? max(0, (int)$payload['total_sold'])
            : 0;
        $avgActive = isset($payload['avg_active_price']) && is_numeric($payload['avg_active_price'])
            ? round(max(0.0, (float)$payload['avg_active_price']), 2)
            : 0.0;
        $totalActive = isset($payload['total_active']) && is_numeric($payload['total_active'])
            ? max(0, (int)$payload['total_active'])
            : 0;

        if (
            array_key_exists('sell_through_rate', $payload)
            && $payload['sell_through_rate'] !== ''
            && $payload['sell_through_rate'] !== null
            && is_numeric($payload['sell_through_rate'])
        ) {
            $str = round(max(0.0, min(100.0, (float)$payload['sell_through_rate'])), 2);
        } elseif ($totalSold > 0 && $totalActive > 0) {
            $str = round(($totalSold / ($totalSold + $totalActive)) * 100, 2);
        } else {
            $str = 0.0;
        }

        $deviceType = trim((string)($payload['device_type'] ?? 'Laptop'));
        if (!in_array($deviceType, ['Laptop', 'Chromebook', 'Toughbook'], true)) {
            $deviceType = 'Laptop';
        }

        $make = trim((string)($payload['make'] ?? 'Other'));
        if (!in_array($make, ['Apple', 'Dell', 'HP', 'Lenovo', 'Other'], true)) {
            $make = 'Other';
        }

        $screenTier = trim((string)($payload['screen_tier'] ?? 'Medium'));
        if (!in_array($screenTier, ['Small', 'Medium', 'Large'], true)) {
            $screenTier = 'Medium';
        }

        $modelName = trim((string)($payload['model_name'] ?? ''));
        if ($modelName === '') {
            $modelName = $searchQuery;
        }

        $cpuGen = trim((string)($payload['cpu_gen'] ?? ''));
        $isBarebones = !empty($payload['is_barebones_baseline']) ? 1 : 0;

        return [
            'search_query' => $searchQuery,
            'device_type' => $deviceType,
            'make' => $make,
            'model_name' => $modelName,
            'cpu_gen' => $cpuGen,
            'screen_tier' => $screenTier,
            'avg_sold_price' => $avgSold,
            'total_sold' => $totalSold,
            'avg_active_price' => $avgActive,
            'total_active' => $totalActive,
            'sell_through_rate' => $str,
            'is_barebones_baseline' => $isBarebones,
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatRow(array $row): array
    {
        $updatedTs = strtotime((string)($row['updated_at'] ?? '')) ?: time();
        $daysOld = max(0, (int)floor((time() - $updatedTs) / 86400));

        return [
            'id' => (int)$row['id'],
            'search_query' => (string)$row['search_query'],
            'device_type' => (string)$row['device_type'],
            'make' => (string)$row['make'],
            'model_name' => (string)$row['model_name'],
            'cpu_gen' => (string)$row['cpu_gen'],
            'screen_tier' => (string)$row['screen_tier'],
            'avg_sold_price' => (float)$row['avg_sold_price'],
            'total_sold' => (int)$row['total_sold'],
            'avg_active_price' => (float)$row['avg_active_price'],
            'total_active' => (int)$row['total_active'],
            'sell_through_rate' => ((float)$row['sell_through_rate'] === 0.0 && (int)$row['total_active'] === 0)
                ? null
                : (float)$row['sell_through_rate'],
            'is_barebones_baseline' => (int)$row['is_barebones_baseline'],
            'updated_at' => (string)$row['updated_at'],
            'days_old' => $daysOld,
            'is_stale' => $daysOld > self::STALE_DAYS,
        ];
    }
}
