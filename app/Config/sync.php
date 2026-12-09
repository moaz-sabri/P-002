<?php
declare(strict_types=1);

// Synced stores for the tam-sync module (Foundation), as in src/js/domain/sync-records.js SYNCED.
// worlds = the list entry · chunks = 16³ blocks of a world · images = the player's pictures (a data URL up to 2 MB).
// Game settings stay on the device.
return [
    'stores' => ['worlds' => 16384, 'chunks' => 1048576, 'images' => 2621440],
    // A chunk has no id field: its id is "<worldId>:<x.y.z>".
    'ids' => ['chunks' => ['worldId', 'key']],
];
