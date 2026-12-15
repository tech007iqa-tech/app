<?php
declare(strict_types=1);

namespace PricingApp\Database;

use PDO;
use RuntimeException;

final class Connection
{
    private static ?PDO $instance = null;
    private static ?array $config = null;

    public static function getConfig(): array
    {
        if (self::$config === null) {
            self::$config = require __DIR__ . '/../../config/app.php';
        }
        return self::$config;
    }

    public static function getPdo(): PDO
    {
        if (self::$instance !== null) {
            return self::$instance;
        }

        $config = self::getConfig();
        $dbPath = $config['db_path'];
        $dbDir = dirname($dbPath);

        if (!is_dir($dbDir) && !mkdir($dbDir, 0775, true) && !is_dir($dbDir)) {
            throw new RuntimeException('Failed to create database directory: ' . $dbDir);
        }

        $pdo = new PDO('sqlite:' . $dbPath, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);

        // Mandatory SQLite WAL & integrity pragmas
        $pdo->exec('PRAGMA journal_mode = WAL;');
        $pdo->exec('PRAGMA busy_timeout = 5000;');
        $pdo->exec('PRAGMA synchronous = NORMAL;');
        $pdo->exec('PRAGMA foreign_keys = ON;');

        self::runMigrationsAndSeed($pdo, $config);

        self::$instance = $pdo;
        return self::$instance;
    }

    private static function runMigrationsAndSeed(PDO $pdo, array $config): void
    {
        $migrationsDir = $config['migrations_dir'];
        $migrationFiles = glob($migrationsDir . '/*.sql') ?: [];
        sort($migrationFiles);

        foreach ($migrationFiles as $file) {
            $sql = file_get_contents($file);
            if ($sql === false) {
                throw new RuntimeException('Failed to read migration file: ' . $file);
            }
            $pdo->exec($sql);
        }

        // Seed default pricing rules automatically if pricing_rules table is empty
        $countStmt = $pdo->query('SELECT COUNT(*) AS cnt FROM pricing_rules');
        $count = (int)($countStmt->fetch()['cnt'] ?? 0);

        if ($count === 0) {
            self::seedDefaultRules($pdo, $config);
        }
    }

    public static function seedDefaultRules(PDO $pdo, ?array $config = null): void
    {
        $config = $config ?? self::getConfig();
        $seedFile = $config['seeds_dir'] . '/default_rules.sql';
        if (!is_file($seedFile)) {
            throw new RuntimeException('Default rules seed file not found: ' . $seedFile);
        }
        $sql = file_get_contents($seedFile);
        if ($sql === false) {
            throw new RuntimeException('Failed to read seed file: ' . $seedFile);
        }

        $pdo->beginTransaction();
        try {
            $pdo->exec($sql);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }
}
