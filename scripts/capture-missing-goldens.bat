@echo off
rem Capture goldens ONLY for the engine tests (engine-tests\**\*.jcz) that have none yet; the
rem existing *.golden.jsonl are left alone. The TS engine is the oracle: review what it writes.
rem Usage (from anywhere):  scripts\capture-missing-goldens.bat          - all test folders
rem                         scripts\capture-missing-goldens.bat tower    - only engine-tests\tower
rem Builds dist\ first (the capture runs the compiled engine).
setlocal
cd /d "%~dp0.."

rem npm is a batch file (npm.cmd): without CALL control would never come back here
call npm run build || exit /b 1
node scripts\capture-golden-ts.mjs %* --missing
