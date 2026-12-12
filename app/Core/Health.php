<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

namespace App\Core;

/**
 * GET /api/health: public state of the project, 200 or 503. App answers it before sessions, routes and middleware,
 * so it works without sign-in and also while the database is down. Everybody can read it: never add an error text,
 * a path, a host or a setting.
 */
final class Health
{
    public const PATH = '/api/health';

    /** @param callable|null $database throws when the database does not answer */
    public static function response(?callable $database = null): Response
    {
        try {
            ($database ?? static fn () => Database::pdo()->query('SELECT 1'))();
            $up = true;
        } catch (\Throwable) {
            $up = false;
        }
        return Response::json(['ok' => $up, 'data' => [
            'status' => $up ? 'ok' : 'fail',
            'project' => self::project(),
            'database' => $up ? 'ok' : 'fail',
            'time' => date('c'),
        ] + Release::info()], $up ? 200 : 503);
    }

    private static function project(): string
    {
        $file = base_path('composer.json');
        $name = is_file($file) ? (json_decode((string) file_get_contents($file), true)['name'] ?? null) : null;
        return is_string($name) ? $name : 'unknown';
    }
}
