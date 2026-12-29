# Starts Docker Desktop on Windows, past the error "...Docker\run\dockerInference: The file cannot be accessed by the
# system". It comes from socket files that the last shutdown left behind. This moves their two folders aside (nothing is
# deleted) and starts Docker. Images, volumes and databases are elsewhere and are not touched.
# Never press "Reset to factory defaults" in that error window: it erases every database and backup.
# Run from the repo root:   powershell -ExecutionPolicy Bypass -File tools/start-docker.ps1
docker info 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { 'Docker is already running.'; exit 0 }
if (Get-Process | Where-Object Name -match '^(Docker Desktop|com\.docker\.)') {
  'Docker Desktop is open but not ready. Wait a minute, or press Quit in its window, then run this again.'; exit 1
}
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
foreach ($folder in "$env:LOCALAPPDATA\Docker\run", "$env:LOCALAPPDATA\docker-secrets-engine") {
  if (Test-Path $folder) { Rename-Item $folder "$(Split-Path $folder -Leaf).stale-$stamp" -ErrorAction Stop }
}
$app = "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe", "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe" |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $app) { 'Docker Desktop is not installed in a known place.'; exit 1 }
Start-Process $app
$start = Get-Date
do { Start-Sleep 3; docker info 2>$null | Out-Null } until ($LASTEXITCODE -eq 0 -or ((Get-Date) - $start).TotalSeconds -gt 180)
if ($LASTEXITCODE -ne 0) { 'Docker did not start within 3 minutes. Look at its window.'; exit 1 }
"Docker is ready after $([int]((Get-Date) - $start).TotalSeconds) s."
