# Generates browser-safe js/config.js from .env (plain HTML/JS static project)
# Rejects secret / service_role keys so they can never be exposed to frontend code.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'
$outFile = Join-Path $root 'js\config.js'

if (-not (Test-Path $envFile)) {
  throw ".env file not found at $envFile. Copy .env.example to .env first."
}

$vars = @{}
Get-Content $envFile | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith('#')) { return }
  $parts = $line -split '=', 2
  if ($parts.Length -eq 2) {
    $vars[$parts[0].Trim()] = $parts[1].Trim().Trim('"').Trim("'")
  }
}

$url = $vars['SUPABASE_URL']
$key = if ($vars['SUPABASE_PUBLISHABLE_KEY']) { $vars['SUPABASE_PUBLISHABLE_KEY'] } else { $vars['SUPABASE_ANON_KEY'] }

if (-not $url -or -not $key) {
  throw "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set in .env"
}

if ($key -match '^sb_secret_' -or $key -match 'service_role') {
  throw "SECURITY BLOCK: Do NOT put secret or service_role keys in frontend configuration!"
}

$content = @"
/* ==========================================================================
   Denim Store Kochi — Generated Public Frontend Config (from .env)
   Gitignored. Contains ONLY public browser-safe values (no secret keys).
   ========================================================================== */

window.APP_CONFIG = {
  SUPABASE_URL: '$url',
  SUPABASE_PUBLISHABLE_KEY: '$key',
  PRODUCTS_TABLE: 'Table',
  STORAGE_BUCKET: 'PRODUCT PHOTOS',
  LOW_STOCK_THRESHOLD: 300,
};
"@

Set-Content -Path $outFile -Value $content -Encoding UTF8
Write-Output "Generated $outFile successfully."
