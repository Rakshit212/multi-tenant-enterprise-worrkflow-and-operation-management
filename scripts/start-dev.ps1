$ErrorActionPreference = "Stop"
Write-Host "Starting EnterpriseFlow Backend & Frontend..." -ForegroundColor Cyan

$root = Split-Path -Parent $PSScriptRoot
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; .\.venv\Scripts\python.exe -m app.database.seed; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm.cmd run dev"

Write-Host "Backend: http://localhost:8000/docs | Frontend: http://localhost:5173" -ForegroundColor Green
