# Started by Windows Task Scheduler. Plays the sound until you press OK.
param([Parameter(Mandatory)][int]$Id)
$alarm = Get-Content -Raw -Encoding UTF8 -Path (Join-Path $PSScriptRoot "alarms\$Id.json") | ConvertFrom-Json
Add-Type -AssemblyName System.Windows.Forms
$media = Join-Path $env:WINDIR 'Media'
$files = @{ sunrise = 'Alarm01.wav'; bells = 'Alarm05.wav'; pulse = 'Alarm03.wav'; birds = 'Alarm09.wav'; custom = '' }
$path = if ($alarm.sound -eq 'custom' -and $alarm.customSound) { $alarm.customSound } else { Join-Path $media $files[[string]$alarm.sound] }
if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { $path = Join-Path $media 'Alarm01.wav' }
$player = New-Object System.Media.SoundPlayer $path
try { $player.PlayLooping() } catch { [System.Media.SystemSounds]::Exclamation.Play() }
$form = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
[System.Windows.Forms.MessageBox]::Show($form, "$($alarm.label)`n$($alarm.time)`n`nPress OK to stop.", 'NOVA AI Alarm') | Out-Null
$player.Stop()
