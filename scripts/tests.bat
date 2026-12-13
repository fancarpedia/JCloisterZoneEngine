@echo off
rem Engine test suite (the add-on fixtures included).
rem Usage (from anywhere):  scripts\tests.bat
rem Arguments go to vitest, e.g.:  scripts\tests.bat tunnel   or   scripts\tests.bat jcz.test
rem Installs and builds dist\ first (for the Test Runner / app); the tests run the TS source.
rem Then captures goldens for the tests that have none yet (as capture-missing-goldens.bat; the
rem existing goldens are left alone) - review any it writes.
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
endlocal & exit /b %RESULT%
