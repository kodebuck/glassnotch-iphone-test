@echo off
rem Starts the iPhone test. Windows asks for permission once: it lets phones on this network reach the test,
rem and that permission is taken back as soon as the test window is closed.
cd /d "%~dp0"
echo Asking Windows to let the phone in. Please choose Yes...
powershell -NoProfile -Command "try { Start-Process powershell -Verb RunAs -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File \"' + (Join-Path (Get-Location) 'allow.ps1') + '\"') } catch { exit 1 }"
if errorlevel 1 ( echo Without that the phone can't reach this PC. Run this again and choose Yes. & pause & exit /b 1 )
for /l %%i in (1,1,20) do ( netsh advfirewall firewall show rule name=GlassNotchTest >nul 2>&1 && goto ready || timeout /t 1 /nobreak >nul )
echo The permission did not arrive. Run this again. & pause & exit /b 1
:ready
GlassNotch-iPhone-test.exe
