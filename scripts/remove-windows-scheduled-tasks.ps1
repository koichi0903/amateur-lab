$taskNames = @(
    "HakkutsuLAB-0030",
    "HakkutsuLAB-1030",
    "HakkutsuLAB-0100-Retry-0030",
    "HakkutsuLAB-1100-Retry-1030",
    "HakkutsuLAB-MyFans-Public-Daily",
    "HakkutsuLAB-TueFri-1800",
    "HakkutsuLAB-Sunday-1800"
)

foreach ($taskName in $taskNames) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Removed (if present): $taskName"
}
