# Open the local dashboard in an Edge app window. Never pass secrets on the command line.
[CmdletBinding()]
param([switch]$Stage, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$edge = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge is required.' }
$port = if ($Stage) { 13100 } else { 3000 }
$address = "http://127.0.0.1:$port"
$stack = if ($Stage) { Join-Path $root 'infra/stage' } else { $root }
$compose = @('compose')
if ($Stage) { $compose += @('--env-file', '.env.stage') }
Push-Location -LiteralPath $stack
try {
    $running = & docker @compose ps --status running --services
    if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop and retry.' }
    if ('dashboard' -notin $running -or 'core' -notin $running) {
        if ($CheckOnly) { throw 'GamePulse is stopped.' }
        if (-not $Stage -and -not (Test-Path -LiteralPath '.env')) {
            & python tools/setup.py
            if ($LASTEXITCODE -ne 0) { throw 'Could not initialize local credentials.' }
        }
        & docker @compose up -d
        if ($LASTEXITCODE -ne 0) { throw 'GamePulse failed to start. Check Docker Compose logs.' }
    }
    $ready = $false
    for ($i=0; $i -lt 60; $i++) {
        try {
            $status = Invoke-RestMethod -Uri "$address/login" -Headers @{'X-GamePulse'='workspace'} -TimeoutSec 3 -MaximumRedirection 0
            if ($status.enabled -is [bool]) { $ready = $true; break }
        } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ready) { throw 'Local GamePulse login service is unavailable.' }
    if ($CheckOnly) { Write-Output "GamePulse ready on $address"; return }
    Start-Process -FilePath $edge -ArgumentList @("--app=$address", "--window-size=1360,900")
} finally {
    Pop-Location
}
