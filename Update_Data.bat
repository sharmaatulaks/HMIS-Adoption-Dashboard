@echo off
setlocal
title ABDM Dashboard - Auto-Update CSV Data
cd /d "%~dp0"

echo ===================================================================
echo   ABDM HMIS Dashboard - Auto-Update CSV Data
echo ===================================================================
echo.

call :find_python
if not defined PY_CMD (
    echo [ERROR] Python was not found on this computer.
    echo Please install Python 3.12 and Playwright first.
    pause
    exit /b 1
)

"%PY_CMD%" "%~dp0abdm_updater.py"
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
    echo [!] Updater exited with code %EXIT_CODE%.
)
pause
exit /b %EXIT_CODE%

:find_python
set "PY_CMD="
for /f "delims=" %%P in ('where python 2^>nul') do (
    if not defined PY_CMD (
        echo "%%P" | findstr /i "WindowsApps" >nul
        if errorlevel 1 (
            if %%~zP GTR 0 set "PY_CMD=%%P"
        )
    )
)
if not defined PY_CMD (
    if exist "%LocalAppData%\Programs\Python\Python312\python.exe" (
        set "PY_CMD=%LocalAppData%\Programs\Python\Python312\python.exe"
    )
)
if not defined PY_CMD (
    for /f "delims=" %%P in ('where py 2^>nul') do (
        if not defined PY_CMD set "PY_CMD=%%P"
    )
)
exit /b 0
