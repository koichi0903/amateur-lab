$ErrorActionPreference = "Stop"
$repoDir = "F:\HakkutsuLAB\workspace\Users\DELL\projects\amateur-lab"
$hostScripts = "F:\HakkutsuLAB\migration\scripts"
$taskName = "HakkutsuLAB-PackageB-Weekly-Revalidate"
$hiddenVbs = "C:\Users\DELL\run-hidden.vbs"
$cmd = Join-Path $hostScripts "run-weekly-package-b-revalidate.cmd"
$runner = Join-Path $hostScripts "package-b-revalidate.mjs"
$sourceCmd = Join-Path $PSScriptRoot "run-weekly-package-b-revalidate.cmd"
$sourceRunner = Join-Path $PSScriptRoot "revalidate-package-b.mjs"
$wscript = Join-Path $env:WINDIR "System32\wscript.exe"
foreach ($path in @($hiddenVbs, $sourceCmd, $sourceRunner, $wscript, $repoDir, $hostScripts)) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Required scheduled-task item is missing: $path" }
}
Copy-Item -LiteralPath $sourceCmd -Destination $cmd -Force
Copy-Item -LiteralPath $sourceRunner -Destination $runner -Force
$action = New-ScheduledTaskAction `
    -Execute $wscript `
    -Argument "$hiddenVbs $cmd" `
    -WorkingDirectory $repoDir
$trigger = New-ScheduledTaskTrigger -Weekly -WeeksInterval 1 -DaysOfWeek Sunday -At "15:30"
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
$principal = New-ScheduledTaskPrincipal `
    -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) `
    -LogonType Interactive `
    -RunLevel Limited
Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Description "Package B weekly full public cache revalidation safety net." `
    -Force | Out-Null
$registered = Get-ScheduledTask -TaskName $taskName
Write-Host "Registered $($registered.TaskName)"
Write-Host "Action: $($registered.Actions.Execute) $($registered.Actions.Arguments)"
