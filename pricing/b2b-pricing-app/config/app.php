<?php
declare(strict_types=1);

return [
    'app_name' => 'B2B Pricing Engine',
    'db_path' => __DIR__ . '/../database/pricing.db',
    'migrations_dir' => __DIR__ . '/../database/migrations',
    'seeds_dir' => __DIR__ . '/../database/seeds',
    'currency_symbol' => '$',
    'allowed_cors_origins' => [
        'https://www.ebay.com',
        'https://ebay.com',
        'http://localhost',
        'http://127.0.0.1',
    ],
];
