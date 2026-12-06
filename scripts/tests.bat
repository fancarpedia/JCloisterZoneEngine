@echo off
rem Engine test suite, WITH the add-on fixtures (JCZ_ADDONS=1).
rem Usage (from anywhere):  scripts\tests.bat            - with add-ons
rem                         scripts\tests.bat base       - without add-ons
rem Other arguments go to vitest, e.g.:  scripts\tests.bat tunnel   or   scripts\tests.bat base jcz.test
rem Tests run the TS source; build dist\ yourself (npm run build) for the Test Runner / app.
setlocal
cd /d "%~dp0.."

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
