@echo off
setlocal

set "ROOT=%~dp0"

start "NETRA Backend" /D "%ROOT%backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
start "NETRA Frontend" /D "%ROOT%frontend" cmd /k "npm.cmd run dev -- --host 127.0.0.1 --port 5173"

timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:5173"

endlocal
