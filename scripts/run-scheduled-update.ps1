param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("daily-0030", "daily-1030", "tue-fri-1800", "sunday-1800")]
    [string]$Group,
    [ValidateSet("amateur-api-catalog", "amateur-mp4-completion")]
    [string]$Task,
    [ValidatePattern("^[0-9a-fA-F-]{36}$")]
    [string]$RetryOfRunId
)

$ErrorActionPreference = "Stop"
$utf8 = [System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding = $utf8
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8
# Node treats the mere presence of FORCE_COLOR as taking precedence over
# NO_COLOR, even when FORCE_COLOR is "0". Keep only one setting so a harmless
# startup warning cannot be promoted to a terminating PowerShell error.
Remove-Item Env:NO_COLOR -ErrorAction SilentlyContinue
$env:FORCE_COLOR = "0"
$projectDir = Split-Path -Parent $PSScriptRoot
# Pin project-scoped state, caches, and temporary files to the migrated F: profile.
$runtimeNode = 'F:\HakkutsuLAB\runtime\nodejs'
$localAppData = 'F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local'
$taskTemp = 'F:\HakkutsuLAB\migration\tmp'
New-Item -ItemType Directory -Path $taskTemp -Force | Out-Null
$env:Path = "$runtimeNode;$env:Path"
$env:LOCALAPPDATA = $localAppData
$env:npm_config_cache = Join-Path $localAppData 'npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $localAppData 'ms-playwright'
$env:BIJYO_VIDEO_DESKTOP_DIR = 'F:\HakkutsuLAB\workspace\Users\DELL\OneDrive\Desktop'
$env:TEMP = $taskTemp
$env:TMP = $taskTemp
$logDir = 'F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local\HakkutsuLAB\scheduled-update-logs'
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$taskSuffix = if ($Task) { "-task-$Task" } else { "" }
$retrySuffix = if ($RetryOfRunId) { "-retry-$($RetryOfRunId.Substring(0, 8))" } else { "" }
$logPath = Join-Path $logDir "$timestamp-$Group$taskSuffix$retrySuffix.log"
$logFile = Split-Path -Leaf $logPath
$runId = [guid]::NewGuid().ToString()
$mutex = [System.Threading.Mutex]::new($false, "HakkutsuLAB-LocalUpdate")
$hasLock = $false

function Invoke-ScheduleMonitor {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Status,
        [string]$Message = ""
    )

    $monitorArguments = @(
        "scripts\scheduled-update-monitor.mjs",
        "--run-id=$runId",
        "--group=$Group",
        "--status=$Status",
        "--log-file=$logFile"
    )
    if ($Message) {
        $monitorArguments += "--error=$Message"
    }

    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & node.exe $monitorArguments 2>&1 | Tee-Object -FilePath $logPath -Append
        if ($LASTEXITCODE -ne 0) {
            "[$(Get-Date -Format o)] WARNING: Schedule monitor exited with code $LASTEXITCODE." |
                Tee-Object -FilePath $logPath -Append
        }
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

try {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    Set-Location -LiteralPath $projectDir
    $hasLock = $mutex.WaitOne(0)
    if (-not $hasLock) {
        "[$(Get-Date -Format o)] Another HakkutsuLAB update is already running. Skipped: $Group" |
            Tee-Object -FilePath $logPath
        Invoke-ScheduleMonitor -Status "skipped"
        exit 0
    }

    $updateTarget = if ($Task) { $Task } else { $Group }
    $taskDescription = if ($Task) { "$Group (task only: $Task)" } else { $Group }
    "[$(Get-Date -Format o)] Starting scheduled update: $taskDescription" |
        Tee-Object -FilePath $logPath
    # Leave PLAYWRIGHT_EXECUTABLE_PATH unset so browserManager resolves the
    # Playwright-managed Chromium from the F: PLAYWRIGHT_BROWSERS_PATH above.
    Invoke-ScheduleMonitor -Status "running"

    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $env:SCHEDULE_RUN_ID = $runId
    $env:SCHEDULE_PARENT_PID = $PID
    $env:SCHEDULE_GROUP = $Group
    if ($RetryOfRunId) {
        $env:SCHEDULE_RETRY_OF_RUN_ID = $RetryOfRunId
        "[$(Get-Date -Format o)] Retry of original run: $RetryOfRunId" |
            Tee-Object -FilePath $logPath -Append
    }
    $env:SCHEDULE_PROGRESS_FILE = Join-Path $logDir "$Group.progress.json"
    # Windows PowerShell converts a native process's stderr lines into
    # ErrorRecord objects. With ErrorActionPreference=Stop, a warning written
    # to stderr used to terminate the task before the updater started. Capture
    # all output, then determine success only from Node's exit code.
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $updateOutput = @(
            & $node "scripts\local-admin-update.mjs" $updateTarget 2>&1 |
                ForEach-Object {
                    if ($_ -is [System.Management.Automation.ErrorRecord] -and $_.Exception.Message) {
                        $_.Exception.Message
                    }
                    else {
                        $_.ToString()
                    }
                } |
                Tee-Object -FilePath $logPath -Append
        )
        $nodeExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }

    if ($nodeExitCode -ne 0) {
        # Prefer the terminal stage error. Earlier readiness ECONNREFUSED lines
        # can be transient and must not replace the actual failed-stage detail.
        $terminalFailurePattern = '\[工程失敗\]|\[失敗\]|\[再検証失敗\]|\[再検証\]'
        $failureDetail = $updateOutput |
            Where-Object { $_ -match $terminalFailurePattern } |
            Select-Object -Last 1
        if (-not $failureDetail -and (Test-Path -LiteralPath $logPath)) {
            $failureDetail = Get-Content -LiteralPath $logPath |
                Where-Object { $_ -match $terminalFailurePattern } |
                Select-Object -Last 1
        }
        if ($failureDetail) {
            throw $failureDetail
        }
        throw "Scheduled update failed with exit code $nodeExitCode."
    }

    "[$(Get-Date -Format o)] Completed scheduled update: $taskDescription" |
        Tee-Object -FilePath $logPath -Append
    $warningDetail = $updateOutput |
        Where-Object { $_ -match '^\[警告\]' } |
        Select-Object -Last 1
    Invoke-ScheduleMonitor -Status "completed" -Message $warningDetail
}
catch {
    $failureMessage = $_.Exception.Message
    "[$(Get-Date -Format o)] ERROR: $failureMessage" |
        Tee-Object -FilePath $logPath -Append
    try {
        Set-Location -LiteralPath $projectDir
        Invoke-ScheduleMonitor -Status "failed" -Message $failureMessage
    }
    catch {
        "[$(Get-Date -Format o)] WARNING: Failed to record schedule error: $($_.Exception.Message)" |
            Tee-Object -FilePath $logPath -Append
    }
    exit 1
}
finally {
    Remove-Item Env:SCHEDULE_RUN_ID -ErrorAction SilentlyContinue
    Remove-Item Env:SCHEDULE_PARENT_PID -ErrorAction SilentlyContinue
    Remove-Item Env:SCHEDULE_GROUP -ErrorAction SilentlyContinue
    Remove-Item Env:SCHEDULE_PROGRESS_FILE -ErrorAction SilentlyContinue
    Remove-Item Env:SCHEDULE_RETRY_OF_RUN_ID -ErrorAction SilentlyContinue
    if ($hasLock) {
        $mutex.ReleaseMutex()
    }
    $mutex.Dispose()
}
