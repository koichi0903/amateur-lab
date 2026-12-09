$ErrorActionPreference = "Stop"
$runner = Join-Path $PSScriptRoot "run-scheduled-update.ps1"
$retryCheck = Join-Path $PSScriptRoot "daily-0030-retry.mjs"
$retryCheck1030 = Join-Path $PSScriptRoot "daily-1030-retry.mjs"
$myfansDailyRunner = Join-Path $PSScriptRoot "run-myfans-public-daily-capture.ps1"
$powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$node = "F:\HakkutsuLAB\runtime\nodejs\node.exe"
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -WakeToRun `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Hours 12)
$principal = New-ScheduledTaskPrincipal `
    -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) `
    -LogonType Interactive `
    -RunLevel Limited

$definitions = @(
    @{
        Name = "HakkutsuLAB-0030"
        Group = "daily-0030"
        Trigger = New-ScheduledTaskTrigger -Daily -At "00:30"
    },
    @{
        Name = "HakkutsuLAB-1030"
        Group = "daily-1030"
        Trigger = New-ScheduledTaskTrigger -Daily -At "10:30"
    },
    @{
        Name = "HakkutsuLAB-0100-Retry-0030"
        Script = $retryCheck
        Executable = $node
        Arguments = "`"$retryCheck`""
        Trigger = New-ScheduledTaskTrigger -Daily -At "01:00"
    },
    @{
        Name = "HakkutsuLAB-1100-Retry-1030"
        Group = "daily-1030-retry-check"
        Script = $retryCheck1030
        Executable = $node
        Arguments = "`"$retryCheck1030`""
        Trigger = New-ScheduledTaskTrigger -Daily -At "11:00"
    },
    @{
        Name = "HakkutsuLAB-MyFans-Public-Daily"
        Group = "MyFans public daily capture"
        Script = $myfansDailyRunner
        Executable = $powershell
        Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$myfansDailyRunner`""
        Trigger = New-ScheduledTaskTrigger -Daily -At "13:00"
    },
    @{
        Name = "HakkutsuLAB-TueFri-1800"
        Group = "tue-fri-1800"
        Trigger = New-ScheduledTaskTrigger -Weekly -WeeksInterval 1 -DaysOfWeek Tuesday, Friday -At "18:00"
    },
    @{
        Name = "HakkutsuLAB-Sunday-1800"
        Group = "sunday-1800"
        Trigger = New-ScheduledTaskTrigger -Weekly -WeeksInterval 1 -DaysOfWeek Sunday -At "18:00"
    }
)

foreach ($definition in $definitions) {
    $descriptionGroup = if ($definition.Group) { $definition.Group } else { "daily-0030 retry check" }
    if ($definition.Script) {
        $action = New-ScheduledTaskAction -Execute $definition.Executable -Argument $definition.Arguments -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
    } else {
        $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$runner`" $($definition.Group)"
        $action = New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
    }
    Register-ScheduledTask `
        -TaskName $definition.Name `
        -Action $action `
        -Trigger $definition.Trigger `
        -Settings $settings `
        -Principal $principal `
        -Description "HakkutsuLAB local update: $descriptionGroup" `
        -Force | Out-Null
    Write-Host "Registered: $($definition.Name)"
}

Write-Host "All HakkutsuLAB scheduled tasks were registered."
Write-Host "Logs: F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local\HakkutsuLAB\scheduled-update-logs"
