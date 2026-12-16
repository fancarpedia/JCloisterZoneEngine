@echo off
rem Engine test suite (the add-on fixtures included).
rem Usage (from anywhere):  scripts\tests.bat
rem Arguments go to vitest, e.g.:  scripts\tests.bat tunnel   or   scripts\tests.bat jcz.test
rem Installs and builds dist\ first (for the Test Runner / app); the tests run the TS source.
rem Then captures goldens for the tests that have none yet (as capture-missing-goldens.bat; the
rem existing goldens are left alone) - review any it writes.
rem When every test passes, starts the dev engine on port 9001 (as rundev.bat; dist\ is already
rem built). On a failure it stops with the failing exit code and starts nothing.
setlocal
cd /d "%~dp0.."

rem npm is a batch file (npm.cmd): without CALL control would never come back here
call npm install || exit /b 1
call npm run build || exit /b 1
echo.
echo === Goldens for tests without one ===
node scripts\capture-golden-ts.mjs --missing || exit /b 1
set ARGS=
:collect
if "%~1"=="" goto run
set ARGS=%ARGS% %1
shift
goto collect

:run
echo.
echo === Engine tests ===
rem never watch: the script ends as soon as the tests have run
call npx vitest run --watch=false%ARGS%
set RESULT=%ERRORLEVEL%
if not "%RESULT%"=="0" (
  echo.
  echo === Tests FAILED - the engine is not started ===
  endlocal & exit /b %RESULT%
)

echo.
echo === All tests passed - starting the engine on port 9001 (Ctrl+C to stop) ===
node dist\cli\jcz-engine.js -p 9001
endlocal & exit /b %ERRORLEVEL%
