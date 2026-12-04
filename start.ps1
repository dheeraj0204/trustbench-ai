# Launch TrustBench AI Backend (FastAPI :8000) and Frontend (Next.js :3000)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting TrustBench AI Backend on http://localhost:8000 ..." -ForegroundColor Cyan
$backend = Start-Process -FilePath "$root\backend\.venv\Scripts\uvicorn.exe" `
    -ArgumentList "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory "$root\backend" `
    -PassThru

Write-Host "Starting TrustBench AI Frontend on http://localhost:3000 ..." -ForegroundColor Cyan
$frontend = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory "$root\frontend" `
    -PassThru

Write-Host "TrustBench AI running. Press Ctrl+C to stop." -ForegroundColor Green
try {
    Wait-Process -Id $backend.Id, $frontend.Id
} finally {
    if (!$backend.HasExited) { Stop-Process -Id $backend.Id -Force }
    if (!$frontend.HasExited) { Stop-Process -Id $frontend.Id -Force }
}
