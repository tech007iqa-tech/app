<?php
declare(strict_types=1);

namespace PricingApp\Repositories;

use PDO;
use PricingApp\Database\Connection;

final class PricingRuleRepository
{
    private PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo ?? Connection::getPdo();
    }

    /**
     * Returns all pricing rules ordered by sort_order, keyed by rule_key.
     *
     * @return array<string, array<string, mixed>>
     */
    public function getAllRules(): array
    {
        $stmt = $this->pdo->query(
            'SELECT rule_key, category, label, operator, value, sort_order, description, is_active, updated_at
             FROM pricing_rules
             ORDER BY sort_order ASC, rule_key ASC'
        );

        $rows = $stmt->fetchAll();
        $keyed = [];
        foreach ($rows as $row) {
            $row['value'] = (float)$row['value'];
            $row['sort_order'] = (int)$row['sort_order'];
            $row['is_active'] = (int)$row['is_active'];
            $keyed[$row['rule_key']] = $row;
        }
        return $keyed;
    }

    /**
     * Returns all pricing rules as an indexed list for JSON UI responses.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getAllRulesList(): array
    {
        return array_values($this->getAllRules());
    }

    /**
     * Updates a single pricing rule value and optional active flag.
     */
    public function updateRule(string $ruleKey, float $value, ?int $isActive = null): bool
    {
        if ($isActive === null) {
            $stmt = $this->pdo->prepare(
                'UPDATE pricing_rules
                 SET value = :value, updated_at = CURRENT_TIMESTAMP
                 WHERE rule_key = :rule_key'
            );
            $stmt->bindValue(':value', $value);
            $stmt->bindValue(':rule_key', $ruleKey, PDO::PARAM_STR);
        } else {
            $stmt = $this->pdo->prepare(
                'UPDATE pricing_rules
                 SET value = :value, is_active = :is_active, updated_at = CURRENT_TIMESTAMP
                 WHERE rule_key = :rule_key'
            );
            $stmt->bindValue(':value', $value);
            $stmt->bindValue(':is_active', $isActive ? 1 : 0, PDO::PARAM_INT);
            $stmt->bindValue(':rule_key', $ruleKey, PDO::PARAM_STR);
        }

        $stmt->execute();
        return $stmt->rowCount() > 0;
    }

    /**
     * Batch-updates rules in a single transaction.
     *
     * @param array<int, array{rule_key: string, value: float|int|string, is_active?: int|bool}> $updates
     */
    public function updateRulesBatch(array $updates): int
    {
        $stmt = $this->pdo->prepare(
            'UPDATE pricing_rules
             SET value = :value, is_active = :is_active, updated_at = CURRENT_TIMESTAMP
             WHERE rule_key = :rule_key'
        );

        $updated = 0;
        $this->pdo->beginTransaction();
        try {
            foreach ($updates as $item) {
                if (!isset($item['rule_key']) || !is_string($item['rule_key'])) {
                    continue;
                }
                if (!isset($item['value']) || !is_numeric($item['value'])) {
                    continue;
                }
                $isActive = array_key_exists('is_active', $item) ? ((int)(bool)$item['is_active']) : 1;

                $stmt->bindValue(':value', (float)$item['value']);
                $stmt->bindValue(':is_active', $isActive, PDO::PARAM_INT);
                $stmt->bindValue(':rule_key', $item['rule_key'], PDO::PARAM_STR);
                $stmt->execute();
                $updated += $stmt->rowCount();
            }
            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $updated;
    }

    /**
     * Restores all default seed rules cleanly.
     */
    public function resetDefaults(): array
    {
        $this->pdo->exec('DELETE FROM pricing_rules;');
        Connection::seedDefaultRules($this->pdo);
        return $this->getAllRulesList();
    }
}
