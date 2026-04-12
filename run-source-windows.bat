@echo off
setlocal enabledelayedexpansion

REM ============================================
REM Ollama Wrangler - Windows Source Runner
REM Clean start script with port management
REM ============================================

REM ============================================
REM PORT CONFIGURATION (Random High Ports)
REM ============================================
set ELECTRON_DEBUG_PORT=62459
set ELECTRON_INSPECT_PORT=64197
set ELECTRON_PORT=53962

REM ============================================
REM COLORS (Windows 10+ ANSI support)
REM ============================================
for /F %%a in ('echo prompt $E ^| cmd') do set "ESC=%%a"
set "RED=%ESC%[91m"
set "GREEN=%ESC%[92m"
set "YELLOW=%ESC%[93m"
set "BLUE=%ESC%[94m"
set "CYAN=%ESC%[96m"
set "MAGENTA=%ESC%[95m"
set "NC=%ESC%[0m"

echo %CYAN%
echo ╔═══════════════════════════════════════════════════════════╗
echo ║       OLLAMA WRANGLER - Windows Source Runner             ║
echo ╚═══════════════════════════════════════════════════════════╝
echo %NC%

echo %BLUE%[INFO]%NC% Working directory: %CD%
echo %BLUE%[INFO]%NC% Configured ports:
echo   - Electron Debug:    %ELECTRON_DEBUG_PORT%
echo   - Electron Inspect:  %ELECTRON_INSPECT_PORT%
echo   - Electron Port:     %ELECTRON_PORT%
echo.

REM ============================================
REM CLEANUP PHASE
REM ============================================
echo %CYAN%--- CLEANUP PHASE ---%NC%
echo %BLUE%[CLEANUP]%NC% Killing processes on configured ports...

for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":%ELECTRON_DEBUG_PORT%" 2^>nul') do (
    echo %YELLOW%[CLEANUP]%NC% Killing PID %%a on port %ELECTRON_DEBUG_PORT%
    taskkill /F /PID %%a 2>nul
)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":%ELECTRON_INSPECT_PORT%" 2^>nul') do (
    echo %YELLOW%[CLEANUP]%NC% Killing PID %%a on port %ELECTRON_INSPECT_PORT%
    taskkill /F /PID %%a 2>nul
)
taskkill /F /IM electron.exe 2>nul
echo.

REM ============================================
REM VERIFICATION PHASE
REM ============================================
echo %CYAN%--- VERIFICATION PHASE ---%NC%
echo %BLUE%[CHECK]%NC% Verifying dependencies...

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo %RED%[ERROR]%NC% Node.js is not installed!
    echo   Install from: https://nodejs.org
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do echo %GREEN%[OK]%NC% Node.js %%i

where npm >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo %RED%[ERROR]%NC% npm is not installed!
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('npm --version') do echo %GREEN%[OK]%NC% npm %%i

where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo %YELLOW%[WARN]%NC% Python not found - some features may not work
) else (
    for /f "tokens=*" %%i in ('python --version 2^>^&1') do echo %GREEN%[OK]%NC% %%i
)

if not exist "node_modules" (
    echo %YELLOW%[SETUP]%NC% Installing dependencies...
    call npm install
)
echo.

REM ============================================
REM LAUNCH PHASE
REM ============================================
echo %CYAN%--- LAUNCH PHASE ---%NC%
echo %GREEN%[START]%NC% Launching Ollama Wrangler...
echo.

set ELECTRON_DEBUG_PORT=%ELECTRON_DEBUG_PORT%
set ELECTRON_INSPECT_PORT=%ELECTRON_INSPECT_PORT%
set ELECTRON_PORT=%ELECTRON_PORT%

if "%1"=="--dev" goto devmode
if "%1"=="-d" goto devmode

echo %GREEN%[MODE]%NC% Standard mode (run from source)
call npm run dev
goto end

:devmode
echo %MAGENTA%[MODE]%NC% Development mode
set NODE_ENV=development
call npm run dev

:end
endlocal
