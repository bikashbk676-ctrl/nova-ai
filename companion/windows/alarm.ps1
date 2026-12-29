# Manages NOVA alarms in Windows Task Scheduler. Input arrives as a JSON file, never as script text.
param([Parameter(Mandatory)][ValidateSet('set','remove','list')][string]$Mode, [string]$InputFile)
$ErrorActionPreference = 'Stop'
$folder = '\NOVA\'

function Get-NovaAlarms {
  @(Get-ScheduledTask -TaskPath $folder -ErrorAction SilentlyContinue | ForEach-Object {
    $info = $_ | Get-ScheduledTaskInfo
    $meta = $_.Description | ConvertFrom-Json
    [pscustomobject]@{
      id = $meta.id; time = $meta.time; days = @($meta.days)
      enabled = ($_.State -ne 'Disabled')
      nextRun = if ($info.NextRunTime) { $info.NextRunTime.ToString('s') } else { $null }
    }
  })
}

if ($Mode -eq 'list') { ConvertTo-Json -InputObject @(Get-NovaAlarms) -Depth 4 -Compress; exit 0 }

$alarm = Get-Content -Raw -Encoding UTF8 -Path $InputFile | ConvertFrom-Json
$id = [int]$alarm.id
$name = "alarm-$id"

if ($Mode -eq 'remove') {
  Unregister-ScheduledTask -TaskPath $folder -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  if (Get-ScheduledTask -TaskPath $folder -TaskName $name -ErrorAction SilentlyContinue) { throw 'Windows did not remove the alarm.' }
  ConvertTo-Json -InputObject @{ removed = $true } -Compress; exit 0
}

$dayNames = 'Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'
$days = @($alarm.days | ForEach-Object { $dayNames[[int]$_] })
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At ([datetime]::ParseExact($alarm.time, 'HH:mm', $null))
$ring = Join-Path $PSScriptRoot 'ring.ps1'
# Only the numeric id goes on the command line; ring.ps1 reads the rest from alarms\<id>.json.
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ring`" -Id $id"
$settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$description = @{ id = $id; time = $alarm.time; days = @($alarm.days) } | ConvertTo-Json -Compress
Register-ScheduledTask -TaskPath $folder -TaskName $name -Trigger $trigger -Action $action -Settings $settings -Description $description -Force | Out-Null

# Report only what Windows itself now says.
$confirmed = Get-NovaAlarms | Where-Object { $_.id -eq $id }
if (-not $confirmed -or -not $confirmed.enabled -or -not $confirmed.nextRun) { throw 'Windows did not confirm the alarm.' }
ConvertTo-Json -InputObject $confirmed -Depth 4 -Compress
