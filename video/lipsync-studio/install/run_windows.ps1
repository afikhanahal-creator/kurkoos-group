Set-Location (Join-Path $PSScriptRoot "..\backend")
$py = "..\.venv\Scripts\python.exe"; if (-not (Test-Path $py)) { $py = "python" }
Write-Host "AI LipSync Studio: http://localhost:8765"
& $py -m uvicorn app:app --port 8765
