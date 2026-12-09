$ErrorActionPreference = "Stop"
$projectDir = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot "myfans-public-daily-capture.mjs"
$runtimeNode = 'F:\HakkutsuLAB\runtime\nodejs'
$localAppData = 'F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local'
$taskTemp = 'F:\HakkutsuLAB\migration\tmp'
$logDir = 'F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local\HakkutsuLAB\scheduled-update-logs'
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$logPath = Join-Path $logDir "$timestamp-myfans-public-daily.log"

New-Item -ItemType Directory -Path $taskTemp -Force | Out-Null
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$env:Path = "$runtimeNode;$env:Path"
$env:LOCALAPPDATA = $localAppData
$env:npm_config_cache = Join-Path $localAppData 'npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $localAppData 'ms-playwright'
$env:TEMP = $taskTemp
$env:TMP = $taskTemp
Set-Location -LiteralPath $projectDir

$mutex = [System.Threading.Mutex]::new($false, "HakkutsuLAB-MyFansPublicDaily")
$hasLock = $false
try {
    $hasLock = $mutex.WaitOne(0)
    if (-not $hasLock) {
        "[$(Get-Date -Format o)] MyFans public capture already running; skipped." | Tee-Object -FilePath $logPath
        exit 0
    }

    "[$(Get-Date -Format o)] Starting MyFans public daily capture." | Tee-Object -FilePath $logPath
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = @(
            & node.exe $runner 2>&1 |
                ForEach-Object { $_.ToString() } |
                Tee-Object -FilePath $logPath -Append
        )
        $nodeExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }

    if ($nodeExitCode -ne 0) {
        throw "MyFans public daily capture failed with exit code $nodeExitCode."
    }
    "[$(Get-Date -Format o)] MyFans public daily capture completed." | Tee-Object -FilePath $logPath -Append
}
catch {
    "[$(Get-Date -Format o)] ERROR: $($_.Exception.Message)" | Tee-Object -FilePath $logPath -Append
    exit 1
}
finally {
    if ($hasLock) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
