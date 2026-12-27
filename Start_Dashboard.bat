@echo off
setlocal
title ABDM - HMIS Onboarding Dashboard (PMU ABDM, DNH ^& DD)
cd /d "%~dp0"

echo ===================================================================
echo   ABDM - HMIS Onboarding Dashboard Toolkit
echo   Developed by: PMU ABDM, DNH and DD
echo ===================================================================
echo.

rem Find a real Python installation (skip 0-byte Windows Store alias stubs)
set "PY_CMD="
for /f "delims=" %%P in ('where python 2^>nul') do (
    if not defined PY_CMD (
        echo "%%P" | findstr /i "WindowsApps" >nul
        if errorlevel 1 (
            if %%~zP GTR 0 set "PY_CMD=%%P"
        )
    )
)

if defined PY_CMD (
    "%PY_CMD%" -c "import http.server" >nul 2>nul
    if errorlevel 1 set "PY_CMD="
)

if not defined PY_CMD (
    for /f "delims=" %%P in ('where py 2^>nul') do (
        if not defined PY_CMD (
            "%%P" -c "import http.server" >nul 2>nul
            if not errorlevel 1 set "PY_CMD=%%P"
        )
    )
)

if defined PY_CMD (
    echo Starting local dashboard server at http://127.0.0.1:8090 ...
    echo Keep this window open while using the dashboard.
    echo Press Ctrl+C to stop the server.
    echo.
    start "" "http://127.0.0.1:8090/"
    "%PY_CMD%" -m http.server 8090 --bind 127.0.0.1
    if errorlevel 1 (
        echo.
        echo Server stopped with an error.
        pause
    )
    goto :eof
)

if exist "%~dp0server.ps1" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8090 -Root "%~dp0."
    if errorlevel 1 (
        echo.
        echo Server stopped with an error.
        pause
    )
    goto :eof
)

echo Python and server.ps1 not found. Opening index.html directly in your browser...
echo (Please drag ^& drop File 1 and File 2 in the upload boxes.)
start "" "%~dp0index.html"
pause
