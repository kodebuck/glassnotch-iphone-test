# Runs as administrator: lets phones on this network reach the test while it is open, and no longer.
$exe = Join-Path $PSScriptRoot 'GlassNotch-iPhone-test.exe'
Remove-NetFirewallRule -DisplayName 'GlassNotchTest' -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName 'GlassNotchTest' -Direction Inbound -Action Allow -Program $exe -Protocol UDP -LocalPort 51774 -RemoteAddress LocalSubnet -Profile Any | Out-Null
for ($i = 0; $i -lt 60; $i++) { $p = Get-Process -Name 'GlassNotch-iPhone-test' -ErrorAction SilentlyContinue; if ($p) { break }; Start-Sleep 1 }
if ($p) { $p | Wait-Process }
Remove-NetFirewallRule -DisplayName 'GlassNotchTest' -ErrorAction SilentlyContinue
