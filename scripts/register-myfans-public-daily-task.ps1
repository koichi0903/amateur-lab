$ErrorActionPreference = "Stop"
$taskName = "HakkutsuLAB-MyFans-Public-Daily"
$runner = Join-Path $PSScriptRoot "run-myfans-public-daily-capture.ps1"
$powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$projectDir = Split-Path -Parent $PSScriptRoot

if (-not (Test-Path -LiteralPath $runner)) {
    throw "MyFans daily runner was not found: $runner"
}

$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -WakeToRun `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Hours 4)
$principal = New-ScheduledTaskPrincipal `
    -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) `
    -LogonType Interactive `
    -RunLevel Limited
$action = New-ScheduledTaskAction `
    -Execute $powershell `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$runner`"" `
    -WorkingDirectory $projectDir
$trigger = New-ScheduledTaskTrigger -Daily -At "13:00"

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Description "Daily MyFans public work snapshots at 13:00 JST" `
    -Force | Out-Null

$registered = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
$registeredAction = $registered.Actions | Select-Object -First 1
if ($registered.State -eq "Disabled" -or $registeredAction.Execute -ne $powershell -or $registeredAction.Arguments -notlike "*$runner*") {
    throw "Scheduled task readback did not match the requested runner."
}
$taskXml = [xml](Export-ScheduledTask -TaskName $taskName -ErrorAction Stop)
$dailyTrigger = $taskXml.Task.Triggers.CalendarTrigger
if (-not $dailyTrigger -or [int]$dailyTrigger.ScheduleByDay.DaysInterval -ne 1) {
    throw "Scheduled task readback did not show a daily trigger."
}
$startBoundary = [datetime]$dailyTrigger.StartBoundary
if ($startBoundary.Hour -ne 13 -or $startBoundary.Minute -ne 0) {
    throw "Scheduled task readback did not show the requested 13:00 start time."
}

[pscustomobject]@{
    TaskName = $registered.TaskName
    State = $registered.State
    Execute = $registeredAction.Execute
    Arguments = $registeredAction.Arguments
    Trigger = "Daily $($startBoundary.ToString('HH:mm'))"
    WorkingDirectory = $registeredAction.WorkingDirectory
} | Format-List
