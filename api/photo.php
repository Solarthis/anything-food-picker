<?php
declare(strict_types=1);
ini_set('display_errors', '0');

/**
 * Anything. — Cached Hybrid Dish Photo Resolver
 * 1. Serves permanently cached local image first ($0.00).
 * 2. Searches free keyless real food photography (TheMealDB -> Wikimedia Commons) and caches it ($0.00).
 * 3. Falls back to Gemini Image Gen (Nano Banana 2 Lite) ONLY when needed, strictly capped per day, and caches forever.
 */

header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=2592000');

$rawSlug = strtolower((string)($_GET['slug'] ?? ''));
$slug = trim((string)preg_replace('/[^a-z0-9-]+/', '-', $rawSlug), '-');
$slug = substr($slug, 0, 56);
$query = substr(trim((string)($_GET['q'] ?? str_replace('-', ' ', $slug))), 0, 64);

if ($slug === '' || strlen($slug) < 2) {
    http_response_code(400);
    exit;
}

$cacheDir = dirname(__DIR__) . '/cache/dishes';
if (!is_dir($cacheDir)) @mkdir($cacheDir, 0755, true);

foreach (['jpg' => 'image/jpeg', 'webp' => 'image/webp', 'png' => 'image/png'] as $ext => $mime) {
    $path = "$cacheDir/$slug.$ext";
    if (is_file($path) && filesize($path) > 512) {
        header("Content-Type: $mime");
        readfile($path);
        exit;
    }
}

function http_get(string $url, int $timeout = 8): ?string {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 3,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_USERAGENT => 'MATSolutions-AnythingApp/2.0 (https://matsolutions.gy/anything/)',
    ]);
    $res = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return ($code === 200 && is_string($res) && strlen($res) > 64) ? $res : null;
}

function save_and_serve(string $bin, string $cacheDir, string $slug): bool {
    $info = @getimagesizefromstring($bin);
    $map = ['image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/png' => 'png'];
    $mime = $info['mime'] ?? '';
    if (!isset($map[$mime])) return false;
    $ext = $map[$mime];
    @file_put_contents("$cacheDir/$slug.$ext", $bin);
    header("Content-Type: $mime");
    echo $bin;
    return true;
}

// Step 1: TheMealDB (free, keyless real plated food photos)
$terms = array_unique(array_filter([$query, implode(' ', array_slice(explode(' ', $query), 0, 2)), explode(' ', $query)[0] ?? '']));
foreach ($terms as $term) {
    $json = http_get('https://www.themealdb.com/api/json/v1/1/search.php?s=' . rawurlencode($term), 6);
    if ($json) {
        $data = json_decode($json, true);
        $thumb = $data['meals'][0]['strMealThumb'] ?? null;
        if (is_string($thumb) && str_starts_with($thumb, 'https://')) {
            $img = http_get($thumb, 8);
            if ($img && save_and_serve($img, $cacheDir, $slug)) exit;
        }
    }
}

// Step 2: Wikimedia Commons real food photo search (free, keyless)
$wikiUrl = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch='
    . rawurlencode($query . ' food dish')
    . '&prop=imageinfo&iiprop=url|mime&iiurlwidth=760&format=json';
$wikiJson = http_get($wikiUrl, 6);
if ($wikiJson) {
    $w = json_decode($wikiJson, true);
    foreach (($w['query']['pages'] ?? []) as $page) {
        $ii = $page['imageinfo'][0] ?? null;
        $u = $ii['thumburl'] ?? $ii['url'] ?? null;
        $m = $ii['mime'] ?? '';
        if (is_string($u) && str_starts_with($u, 'https://') && in_array($m, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            $img = http_get($u, 8);
            if ($img && save_and_serve($img, $cacheDir, $slug)) exit;
        }
    }
}

// Step 3: Optional cached Gemini Image Gen fallback (strictly capped daily)
$home = $_SERVER['HOME'] ?? getenv('HOME') ?: '';
$envCandidates = [
    dirname(__DIR__, 4) . '/private/anything.env',
    dirname(__DIR__, 3) . '/private/anything.env',
    dirname(__DIR__, 2) . '/private/anything.env',
];
if ($home !== '') array_unshift($envCandidates, $home . '/domains/private/anything.env');
$cfg = [];
foreach ($envCandidates as $envPath) {
    if (is_readable($envPath)) {
        $cfg = @parse_ini_file($envPath, false, INI_SCANNER_RAW) ?: [];
        break;
    }
}
$apiKey = trim((string)($cfg['GEMINI_API_KEY'] ?? getenv('GEMINI_API_KEY') ?: ''), " \t\n\r\"'");
$imgModel = trim((string)($cfg['GEMINI_IMAGE_MODEL'] ?? 'gemini-3.1-flash-lite-image'), " \t\n\r\"'");
$dailyLimit = (int)($cfg['DAILY_IMAGEN_LIMIT'] ?? 20);

if ($apiKey !== '' && $dailyLimit > 0) {
    $limitDir = sys_get_temp_dir() . '/mat_anything_limits';
    if (!is_dir($limitDir)) @mkdir($limitDir, 0700, true);
    $countFile = "$limitDir/imagen_" . gmdate('Y-m-d') . '.count';
    $allowGen = false;
    $fp = @fopen($countFile, 'c+');
    if ($fp && flock($fp, LOCK_EX)) {
        $c = (int)trim((string)stream_get_contents($fp));
        if ($c < $dailyLimit) {
            $allowGen = true;
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, (string)($c + 1));
        }
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    if ($allowGen) {
        $url = 'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($imgModel) . ':generateContent?key=' . rawurlencode($apiKey);
        $payload = [
            'contents' => [['parts' => [['text' => "Editorial overhead food photography of plated {$query} on a warm ceramic plate, sunlit wooden table, natural appetizing light, zero text, zero watermark."]]]],
            'generationConfig' => ['responseModalities' => ['IMAGE']],
        ];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
        ]);
        $res = curl_exec($ch);
        $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        if ($http === 200 && is_string($res)) {
            $j = json_decode($res, true);
            foreach (($j['candidates'][0]['content']['parts'] ?? []) as $part) {
                if (!empty($part['inlineData']['data'])) {
                    $bin = base64_decode((string)$part['inlineData']['data'], true);
                    if ($bin && save_and_serve($bin, $cacheDir, $slug)) exit;
                }
            }
        }
    }
}

// Graceful editorial SVG placeholder if offline/unmatched
header('Content-Type: image/svg+xml; charset=utf-8');
$safeTitle = htmlspecialchars(substr($query, 0, 32), ENT_QUOTES, 'UTF-8');
echo "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 560'><rect width='800' height='560' fill='#EFEAE3'/><circle cx='400' cy='250' r='130' fill='#7B162E' opacity='.12'/><circle cx='400' cy='250' r='90' fill='#FFFFFF' stroke='#7B162E' stroke-width='6'/><text x='400' y='440' text-anchor='middle' font-family='sans-serif' font-weight='800' font-size='32' fill='#140A0D'>{$safeTitle}</text></svg>";
