@echo off
setlocal
title ABDM Dashboard - One-Time Step Recorder (Training)
cd /d "%~dp0"

echo ===================================================================
echo   ABDM Dashboard - One-Time Step Recorder
echo ===================================================================
echo.
echo A Chrome window and Playwright Inspector will open.
echo 1. Log in manually (username, password, OTP, CAPTCHA).
echo 2. Click "Reporting solution".
echo 3. Select State: The Dadra And Nagar Haveli and Daman and Diu
echo 4. Keep earliest start date and select Today as end date.
echo 5. Click Download for all 3 CSV reports:
echo      - ABDM_Enabled_Facilities.csv
echo      - Scan and Share_details.csv
echo      - Health Records Linked_details.csv
echo 6. Close the Chrome window when done.
echo.
echo NOTE: Your clicks are saved locally to abdm_recorded_raw.py
echo       (which is git-ignored so credentials are NEVER pushed).
echo       Do NOT commit or share raw login lines.
echo.
pause

call :find_python
if not defined PY_CMD (
    echo [ERROR] Python was not found on this computer.
    pause
    exit /b 1
)

"%PY_CMD%" -m playwright codegen --target python --channel chrome -o "%~dp0abdm_recorded_raw.py" "https://dashboard.abdm.gov.in/abdm/"

echo.
echo Recording saved to: %~dp0abdm_recorded_raw.py
echo Share only the Reporting solution / filter / download lines
echo (remove your username/password lines first) so we can build
echo the fully automatic abdm_workflow.py script!
echo.
pause
exit /b 0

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
