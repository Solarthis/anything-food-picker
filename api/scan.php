<?php
declare(strict_types=1);
ini_set('display_errors', '0');

/**
 * Anything. — Hardened Multimodal Fridge Scanner Endpoint
 * - Loads ANTHROPIC_API_KEY strictly from outside public_html (~/domains/private/anything.env) or environment.
 * - Primary model: claude-haiku-5-5 (~800ms ultra-fast vision + JSON); optional "chef" mode or fallback: claude-sonnet-5-5.
 * - Enforces origin allowlist, magic-byte image validation, per-IP rate limit, and global daily cap.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');

function fail(int $code, string $msg, array $extra = []): never {
    http_response_code($code);
    echo json_encode(array_merge(['ok' => false, 'error' => $msg], $extra), JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'Method not allowed. Use POST.');
}

function load_config(): array {
    $cfg = [
        'ANTHROPIC_API_KEY' => getenv('ANTHROPIC_API_KEY') ?: '',
        'ANTHROPIC_MODEL' => getenv('ANTHROPIC_MODEL') ?: 'claude-haiku-5-5',
        'ANTHROPIC_CHEF_MODEL' => getenv('ANTHROPIC_CHEF_MODEL') ?: 'claude-sonnet-5-5',
        'DAILY_SCAN_LIMIT' => (int)(getenv('DAILY_SCAN_LIMIT') ?: 250),
        'ALLOWED_ORIGINS' => getenv('ALLOWED_ORIGINS') ?: 'https://matsolutions.gy,http://localhost,http://127.0.0.1',
    ];
    $home = $_SERVER['HOME'] ?? getenv('HOME') ?: '';
    $candidates = [
        dirname(__DIR__, 4) . '/private/anything.env',
        dirname(__DIR__, 3) . '/private/anything.env',
        dirname(__DIR__, 2) . '/private/anything.env',
    ];
    if ($home !== '') array_unshift($candidates, $home . '/domains/private/anything.env');
    foreach ($candidates as $path) {
        if (is_readable($path)) {
            $parsed = @parse_ini_file($path, false, INI_SCANNER_RAW);
            if (is_array($parsed)) {
                foreach ($parsed as $k => $v) {
                    $cfg[$k] = trim((string)$v, " \t\n\r\"'");
                }
            }
            break;
        }
    }
    return $cfg;
}

$cfg = load_config();
if (empty($cfg['ANTHROPIC_API_KEY'])) {
    fail(503, 'Scanner is not configured yet on this server.', ['code' => 'NO_KEY']);
}

// Strict Origin/Referer guard
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$referer = $_SERVER['HTTP_REFERER'] ?? '';
$allowed = array_filter(array_map('trim', explode(',', (string)$cfg['ALLOWED_ORIGINS'])));
if ($origin !== '') {
    $okOrigin = false;
    foreach ($allowed as $a) {
        if (stripos($origin, $a) === 0) { $okOrigin = true; break; }
    }
    if (!$okOrigin) fail(403, 'Origin not permitted.');
} elseif ($referer !== '') {
    $okRef = false;
    foreach ($allowed as $a) {
        if (stripos($referer, $a) === 0) { $okRef = true; break; }
    }
    if (!$okRef) fail(403, 'Referer not permitted.');
}

// Rate limit + daily global budget fuse (stored safely in temp dir)
function check_limits(int $dailyCap): void {
    $dir = sys_get_temp_dir() . '/mat_anything_limits';
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    $today = gmdate('Y-m-d');
    $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . '|anything_salt_v2');

    $dayFile = "$dir/daily_$today.count";
    $fp = @fopen($dayFile, 'c+');
    if ($fp && flock($fp, LOCK_EX)) {
        $count = (int)trim((string)stream_get_contents($fp));
        if ($count >= $dailyCap) {
            flock($fp, LOCK_UN);
            fclose($fp);
            fail(429, 'Daily AI fridge scan limit reached. Swipe mode & Couple Match are still unlimited!', ['code' => 'DAILY_CAP']);
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string)($count + 1));
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    $ipFile = "$dir/ip_" . substr($ip, 0, 20) . '.json';
    $now = time();
    $fp2 = @fopen($ipFile, 'c+');
    if ($fp2 && flock($fp2, LOCK_EX)) {
        $raw = stream_get_contents($fp2);
        $hits = json_decode($raw ?: '[]', true);
        if (!is_array($hits)) $hits = [];
        $hits = array_values(array_filter($hits, fn($ts) => is_int($ts) && ($now - $ts) < 3600));
        if (count($hits) >= 12) {
            flock($fp2, LOCK_UN);
            fclose($fp2);
            fail(429, 'Max 12 fridge scans per hour — try swiping your current meals first.', ['code' => 'RATE_LIMIT']);
        }
        $hits[] = $now;
        ftruncate($fp2, 0);
        rewind($fp2);
        fwrite($fp2, json_encode($hits));
        flock($fp2, LOCK_UN);
        fclose($fp2);
    }
}

$rawBody = file_get_contents('php://input', false, null, 0, 10 * 1024 * 1024);
if (!$rawBody) fail(400, 'Empty request body.');
$body = json_decode($rawBody, true);
if (!is_array($body)) fail(400, 'Invalid JSON body.');

$imagesIn = $body['images'] ?? [];
$customIngredients = array_values(array_filter(
    array_map(fn($s) => substr(trim((string)$s), 0, 40), is_array($body['customIngredients'] ?? null) ? $body['customIngredients'] : []),
    fn($s) => $s !== ''
));
$customIngredients = array_slice($customIngredients, 0, 25);

if ((!is_array($imagesIn) || count($imagesIn) === 0) && count($customIngredients) === 0) {
    fail(400, 'Upload 1 to 4 fridge photos or provide ingredients.');
}
if (is_array($imagesIn) && count($imagesIn) > 4) {
    fail(400, 'Maximum 4 photos per scan.');
}

$mood = preg_replace('/[^a-z-]/', '', strtolower((string)($body['mood'] ?? 'anything'))) ?: 'anything';
$modeQuality = strtolower((string)($body['quality'] ?? 'fast')) === 'chef' ? 'chef' : 'fast';
$disliked = array_slice(
    array_values(array_filter(array_map(fn($s) => preg_replace('/[^a-z-]/', '', strtolower((string)$s)), is_array($body['dislikedTags'] ?? null) ? $body['dislikedTags'] : []))),
    0,
    10
);

// Validate every uploaded image by real magic bytes
$contentBlocks = [];
$validImageCount = 0;
foreach ((is_array($imagesIn) ? $imagesIn : []) as $img) {
    if (!is_array($img) || empty($img['data'])) continue;
    $b64 = preg_replace('#^data:image/[a-zA-Z0-9.+-]+;base64,#', '', (string)$img['data']);
    $bin = base64_decode($b64, true);
    if ($bin === false || strlen($bin) < 256 || strlen($bin) > 2_500_000) {
        fail(400, 'Each image must be a valid photo under 2.4 MB.');
    }
    $info = @getimagesizefromstring($bin);
    $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!$info || !in_array($info['mime'] ?? '', $allowedMimes, true)) {
        fail(400, 'Unsupported image type. Use JPEG, PNG, or WebP.');
    }
    $contentBlocks[] = [
        'type' => 'image',
        'source' => [
            'type' => 'base64',
            'media_type' => $info['mime'],
            'data' => base64_encode($bin),
        ]
    ];
    $validImageCount++;
}

check_limits((int)$cfg['DAILY_SCAN_LIMIT']);

$extraText = count($customIngredients) ? ('User also confirmed these ingredients: ' . implode(', ', $customIngredients) . '.') : '';
$dislikeText = count($disliked) ? ('Avoid these disliked vibes/tags: ' . implode(', ', $disliked) . '.') : '';

$prompt = <<<PROMPT
You are a rapid culinary vision agent inside "Anything.", a Guyanese & global food decider web app.
Inspect all provided fridge/pantry/counter photos carefully.
1. List every clearly visible edible ingredient (clean short names, max 20 items). Never hallucinate unseen meat or specialty items.
2. Suggest 6 simple, realistic, mouth-watering meals the user can actually cook RIGHT NOW using mostly the visible ingredients + basic pantry staples (salt, oil, pepper, garlic, onion, water). Include 1-2 Guyanese/Caribbean-friendly dishes whenever ingredients fit naturally.
3. Requested mood: "{$mood}". {$extraText} {$dislikeText}
4. Reply with ONLY raw valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "ingredients": ["string"],
  "summaryNote": "1 short witty line about what you spotted in the fridge (max 90 chars)",
  "meals": [
    {
      "id": "m1",
      "name": "Dish Title (max 44 chars)",
      "tag": "e.g. 15-Min Skillet / Guyanese Comfort / Quick Bowl",
      "cookTime": "e.g. 18 min",
      "difficulty": "Easy",
      "vibe": "1 crisp appetizing sentence (max 95 chars)",
      "matchedIngredients": ["from fridge"],
      "pantryExtras": ["optional basic staple"],
      "flavorTags": ["pick 2-4 from: crispy, spicy, saucy, sweet, savory, light, heavy, quick, comfort, guyanese, poultry, seafood, veggie"],
      "steps": ["Step 1 (concise)...", "Step 2...", "Step 3...", "Step 4..."],
      "imageQuery": "2-4 clean English words for real food photo lookup e.g. garlic butter chicken rice"
    }
  ]
}
PROMPT;

$contentBlocks[] = ['type' => 'text', 'text' => $prompt];

function call_anthropic(string $model, string $apiKey, array $contentBlocks): array {
    $payload = [
        'model' => $model,
        'max_tokens' => 4096,
        'system' => 'You are an expert fast culinary vision planner. Keep each meal concise and output strict raw JSON only, with zero markdown fences or extra text.',
        'messages' => [
            ['role' => 'user', 'content' => $contentBlocks],
        ],
    ];
    $ch = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => [
            'x-api-key: ' . $apiKey,
            'anthropic-version: 2023-06-01',
            'content-type: application/json',
        ],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
    ]);
    $t0 = microtime(true);
    $res = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    return ['http' => $http, 'body' => $res, 'err' => $err, 'ms' => (int)round((microtime(true) - $t0) * 1000)];
}

$primaryModel = $modeQuality === 'chef' ? (string)$cfg['ANTHROPIC_CHEF_MODEL'] : (string)$cfg['ANTHROPIC_MODEL'];
$fallbackModel = $modeQuality === 'chef' ? (string)$cfg['ANTHROPIC_MODEL'] : (string)$cfg['ANTHROPIC_CHEF_MODEL'];

$modelUsed = $primaryModel;
$resp = call_anthropic($modelUsed, (string)$cfg['ANTHROPIC_API_KEY'], $contentBlocks);

if ($resp['http'] !== 200 && $fallbackModel !== '' && $fallbackModel !== $modelUsed) {
    $resp2 = call_anthropic($fallbackModel, (string)$cfg['ANTHROPIC_API_KEY'], $contentBlocks);
    if ($resp2['http'] === 200) {
        $resp = $resp2;
        $modelUsed = $fallbackModel;
    }
}

if ($resp['http'] !== 200) {
    if ($resp['http'] === 429 || $resp['http'] === 529) {
        fail(503, 'Kitchen scanner is busy for a second. Try again in a moment!', ['code' => 'UPSTREAM_BUSY']);
    }
    fail(502, 'Vision scanner hit a snag. Try again with a clearer photo.', ['code' => 'UPSTREAM_ERROR']);
}

$outer = json_decode((string)$resp['body'], true);
$rawText = '';
foreach (($outer['content'] ?? []) as $blk) {
    if (($blk['type'] ?? '') === 'text' && isset($blk['text'])) {
        $rawText .= (string)$blk['text'];
    }
}
$rawText = trim($rawText);
// Strip optional markdown code fences and isolate outer JSON object
$rawText = preg_replace('/^```(?:json)?\s*/i', '', $rawText);
$rawText = preg_replace('/\s*```$/', '', trim((string)$rawText));
$sPos = strpos((string)$rawText, '{');
$ePos = strrpos((string)$rawText, '}');
if ($sPos !== false && $ePos !== false && $ePos > $sPos) {
    $rawText = substr((string)$rawText, $sPos, $ePos - $sPos + 1);
}
$parsed = json_decode((string)$rawText, true);
if (!is_array($parsed) || empty($parsed['meals']) || !is_array($parsed['meals'])) {
    fail(502, 'Could not parse meal ideas from scan. Try a clearer photo.');
}

$ingredients = array_values(array_slice(array_map(fn($s) => substr(trim((string)$s), 0, 40), is_array($parsed['ingredients'] ?? null) ? $parsed['ingredients'] : []), 0, 22));
$meals = [];
foreach (array_slice($parsed['meals'], 0, 6) as $i => $m) {
    if (!is_array($m) || empty($m['name'])) continue;
    $name = substr(trim((string)$m['name']), 0, 56);
    $q = substr(trim((string)($m['imageQuery'] ?? $name)), 0, 64);
    $slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower($q)), '-') ?: ('dish-' . ($i + 1));
    $meals[] = [
        'id' => 'ai_' . ($i + 1) . '_' . substr(md5($name), 0, 6),
        'name' => $name,
        'tag' => substr(trim((string)($m['tag'] ?? 'From Your Fridge')), 0, 28),
        'cookTime' => substr(trim((string)($m['cookTime'] ?? '20 min')), 0, 18),
        'difficulty' => in_array($m['difficulty'] ?? '', ['Easy', 'Medium'], true) ? $m['difficulty'] : 'Easy',
        'vibe' => substr(trim((string)($m['vibe'] ?? 'Cooked straight from what you already have.')), 0, 120),
        'matchedIngredients' => array_slice(array_map(fn($s) => substr(trim((string)$s), 0, 32), is_array($m['matchedIngredients'] ?? null) ? $m['matchedIngredients'] : []), 0, 8),
        'pantryExtras' => array_slice(array_map(fn($s) => substr(trim((string)$s), 0, 32), is_array($m['pantryExtras'] ?? null) ? $m['pantryExtras'] : []), 0, 5),
        'flavorTags' => array_slice(array_map(fn($s) => preg_replace('/[^a-z-]/', '', strtolower((string)$s)), is_array($m['flavorTags'] ?? null) ? $m['flavorTags'] : []), 0, 5),
        'steps' => array_slice(array_map(fn($s) => substr(trim((string)$s), 0, 220), is_array($m['steps'] ?? null) ? $m['steps'] : []), 0, 7),
        'photoUrl' => './api/photo.php?slug=' . rawurlencode(substr($slug, 0, 56)) . '&q=' . rawurlencode($q),
        'maps' => $name . ' recipe',
    ];
}

$displayModel = str_contains($modelUsed, 'sonnet') ? 'Claude Sonnet 5.5' : 'Claude Haiku 5.5';

echo json_encode([
    'ok' => true,
    'model' => $displayModel,
    'modelId' => $modelUsed,
    'scanMs' => $resp['ms'],
    'photoCount' => $validImageCount,
    'summaryNote' => substr(trim((string)($parsed['summaryNote'] ?? 'Spotted your fridge lineup.')), 0, 110),
    'steps' => [
        ['id' => 'vision', 'label' => $validImageCount ? "Scanned {$validImageCount} photo" . ($validImageCount === 1 ? '' : 's') : 'Read your ingredient list', 'detail' => count($ingredients) . ' items identified'],
        ['id' => 'plan', 'label' => 'Built ' . count($meals) . ' fridge meals', 'detail' => "{$displayModel} ({$resp['ms']}ms)"],
        ['id' => 'photos', 'label' => 'Matched plated dish photos', 'detail' => 'Cached real food photography'],
    ],
    'ingredients' => $ingredients,
    'meals' => $meals,
], JSON_UNESCAPED_SLASHES);
