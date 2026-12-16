@echo off
setlocal
cd /d "%~dp0"
if /i "%~1"=="--conferir" (
  powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Testar-Bruna.ps1" -Conferir
  exit /b
)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Testar-Bruna.ps1"
set "result=%errorlevel%"
pause
exit /b %result%
