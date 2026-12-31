# Local-only desktop with an outbound, read-only Roblox poller.
[CmdletBinding()]
param([switch]$Configure, [switch]$TestPlace, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$profileName = if ($TestPlace) { 'test' } else { 'live' }
$folder = Join-Path $env:LOCALAPPDATA 'GamePulse'
$profileFile = Join-Path $folder "$profileName.xml"
Push-Location $root
try {
    if (!(Test-Path infra/stage/.env.stage)) {
        python infra/stage/bootstrap.py
        if ($LASTEXITCODE) { throw 'Could not initialize private owner.' }
    }
    $argsBridge = @('infra/stage/bridge.py')
    if ($TestPlace) { $argsBridge += '--studio' }
    & "$PSScriptRoot/GamePulse.ps1" -Stage -CheckOnly:$CheckOnly
    if ($CheckOnly) { $argsBridge += '--prepare' }
    else {
        if ($Configure -or !(Test-Path $profileFile)) {
            $universe = Read-Host 'Roblox universe ID (experience ID, not place ID)'
            if ($universe -notmatch '^[1-9][0-9]{0,18}$') { throw 'Invalid universe ID' }
            $secret = Read-Host 'Open Cloud key (memory-store.sorted-map:read only)' -AsSecureString
            if (!$secret.Length) { throw 'Missing key' }
            New-Item -ItemType Directory -Force $folder | Out-Null
            [pscredential]::new($universe,$secret) | Export-Clixml -LiteralPath $profileFile
        }
        $login = Import-Clixml -LiteralPath $profileFile
        $argsBridge += @('--universe', $login.UserName)
        $argsBridge += '--key-stdin'
        $login.GetNetworkCredential().Password | python @argsBridge
    }
    if ($CheckOnly) { python @argsBridge }
    if ($LASTEXITCODE) { throw 'Bridge stopped. Check the message above.' }
} finally {
    $login = $null
    Pop-Location
}
