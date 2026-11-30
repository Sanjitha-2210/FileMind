$backendRunning = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue

if (-not $backendRunning) {
    Write-Host "[FileMind] Starting background FastAPI server on 127.0.0.1:8000..." -ForegroundColor Green
    $backendProcess = Start-Process -FilePath "$PSScriptRoot\backend\.venv\Scripts\python.exe" `
        -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8000" `
        -WorkingDirectory "$PSScriptRoot\backend" `
        -WindowStyle Hidden `
        -PassThru

    # Wait up to 5 seconds for backend to become available
    $maxWait = 10
    $connected = $false
    while ($maxWait -gt 0) {
        Start-Sleep -Milliseconds 500
        $check = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
        if ($check) {
            $connected = $true
            break
        }
        $maxWait--
    }

    if ($connected) {
        Write-Host "[FileMind] Backend started successfully (PID: $($backendProcess.Id))." -ForegroundColor Cyan
    } else {
        Write-Warning "[FileMind] Backend did not report ready within timeout. Check logs."
    }
} else {
    Write-Host "[FileMind] Backend server is already running on port 8000." -ForegroundColor Cyan
}

# Start frontend dev server
npm run dev --prefix frontend
