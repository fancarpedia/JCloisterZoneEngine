@echo off
rem Engine test suite, WITH the add-on fixtures (JCZ_ADDONS=1).
rem Usage (from anywhere):  scripts\tests.bat            - with add-ons
rem                         scripts\tests.bat base       - without add-ons
rem Other arguments go to vitest, e.g.:  scripts\tests.bat tunnel   or   scripts\tests.bat base jcz.test
rem Installs and builds dist\ first (for the Test Runner / app); the tests run the TS source.
setlocal
cd /d "%~dp0.."

rem npm is a batch file (npm.cmd): without CALL control would never come back here
call npm install || exit /b 1
call npm run build || exit /b 1
set JCZ_ADDONS=1
if /i "%~1"=="base" (set JCZ_ADDONS=& shift)

set ARGS=
:collect
if "%~1"=="" goto run
set ARGS=%ARGS% %1
shift
goto collect

:run
echo.
if defined JCZ_ADDONS (echo === Engine tests with add-ons ===) else (echo === Engine tests without add-ons ===)
call npx vitest run%ARGS%
set RESULT=%ERRORLEVEL%
endlocal & exit /b %RESULT%
