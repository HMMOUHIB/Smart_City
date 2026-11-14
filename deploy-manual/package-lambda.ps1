# Builds deploy-manual/lambda.zip: the backend code + its production dependencies.
# The same zip is uploaded to the 6 Lambda functions (each one uses a different handler).
# Run from the project root:  .\deploy-manual\package-lambda.ps1
$ErrorActionPreference = "Stop"
$root  = Split-Path -Parent $PSScriptRoot
$build = Join-Path $PSScriptRoot "build"
$zip   = Join-Path $PSScriptRoot "lambda.zip"

if (Test-Path $build) { Remove-Item $build -Recurse -Force }
if (Test-Path $zip)   { Remove-Item $zip -Force }
New-Item -ItemType Directory $build | Out-Null

# 1. Copy only what Lambda needs (no tests, no local server, no .env)
Copy-Item (Join-Path $root "backend\src") (Join-Path $build "src") -Recurse
Copy-Item (Join-Path $root "backend\package.json") $build

# 2. Production dependencies only (the AWS SDK v3 clients)
Push-Location $build
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "npm install failed" }

# 3. Zip with tar.exe (built into Windows 10/11). Not Compress-Archive: on Windows PowerShell 5.1
#    it writes "\" in paths, and Lambda (Linux) then cannot find src/handlers/....
tar -a -c -f $zip src package.json node_modules
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "zip failed" }
Pop-Location

$size = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "OK: $zip ($size MB). Upload it to each Lambda (Code > Upload from > .zip file)." -ForegroundColor Green
