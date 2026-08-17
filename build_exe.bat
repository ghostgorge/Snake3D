@echo off
setlocal enabledelayedexpansion
title Build CUBE SERPENT
cd /d "%~dp0"

echo ==================================================
echo   CUBE SERPENT - build single exe
echo ==================================================
echo.

rem ---- pick an interpreter -------------------------------------------
rem The "python" on PATH is Anaconda on this machine and its pyodbc
rem metadata is broken, so any pip call there dies. Try the launcher
rem versions first and only fall back to plain python.
set PY=
for %%V in (3.12 3.11 3.9 3.8) do (
    if not defined PY (
        py -%%V -c "import sys" >nul 2>&1
        if !errorlevel! equ 0 set PY=py -%%V
    )
)
if not defined PY (
    python -c "import sys" >nul 2>&1
    if !errorlevel! equ 0 set PY=python
)
if not defined PY (
    echo [X] No usable Python found. Install Python 3.9+ and retry.
    pause
    exit /b 1
)
echo [i] Interpreter: %PY%
%PY% -c "import sys;print(sys.version)"
echo.

rem ---- dependency check --------------------------------------------
rem Import first. If the imports pass we never touch pip at all,
rem which is the whole point: pip on the broken env always crashes.
%PY% -c "import pygame, numpy, PyInstaller" >nul 2>&1
if !errorlevel! equ 0 (
    echo [i] Dependencies already present, skipping pip.
) else (
    echo [i] Installing dependencies...
    %PY% -m pip install pygame numpy pyinstaller
    %PY% -c "import pygame, numpy, PyInstaller" >nul 2>&1
    if !errorlevel! neq 0 (
        echo [X] Dependencies still missing after install.
        pause
        exit /b 1
    )
)
echo.

rem ---- self test ----------------------------------------------------
echo [i] Running self test...
%PY% selftest.py
if !errorlevel! neq 0 (
    echo [X] Self test failed. Build aborted.
    pause
    exit /b 1
)
echo.

rem ---- clean --------------------------------------------------------
if exist build rmdir /s /q build
if exist dist rmdir /s /q dist

rem ---- build --------------------------------------------------------
echo [i] Packing with PyInstaller...
%PY% -m PyInstaller CubeSerpent.spec --noconfirm --clean
if !errorlevel! neq 0 (
    echo [X] PyInstaller returned an error.
    pause
    exit /b 1
)
echo.

rem ---- verify -------------------------------------------------------
if not exist "dist\CubeSerpent.exe" (
    echo [X] dist\CubeSerpent.exe was not produced.
    pause
    exit /b 1
)
for %%F in ("dist\CubeSerpent.exe") do set SIZE=%%~zF
echo [i] Output size: !SIZE! bytes
if !SIZE! LSS 1000000 (
    echo [X] The exe is under 1 MB, so it is not a real bundle.
    echo     Something overwrote it. Delete dist and build again.
    pause
    exit /b 1
)

echo.
echo ==================================================
echo   Done.  dist\CubeSerpent.exe
echo ==================================================
pause
