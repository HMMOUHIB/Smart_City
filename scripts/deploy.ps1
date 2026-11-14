# Full deployment to the AWS Academy Learner Lab (Windows PowerShell).
#   1. Paste the lab credentials (AWS Details > AWS CLI) into %UserProfile%\.aws\credentials
#   2. From the project root:  .\scripts\deploy.ps1            (add -Seed the first time)
# Re-run it after every change: it is idempotent.
param(
  [switch]$Seed,
  [switch]$Demo,
  [string]$Stack = "smartcity",
  [string]$Region = "us-east-1"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "== 1/5 Checking AWS credentials" -ForegroundColor Cyan
aws sts get-caller-identity --region $Region | Out-Host
if ($LASTEXITCODE -ne 0) { throw "AWS credentials missing or expired: restart the Learner Lab and paste the new ones." }

# The JWT secret is generated once and kept in .jwt-secret (git-ignored).
$secretFile = Join-Path $root ".jwt-secret"
if (-not (Test-Path $secretFile)) {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  [Convert]::ToBase64String($bytes) | Set-Content -NoNewline $secretFile
}
$secret = (Get-Content $secretFile -Raw).Trim()

Write-Host "== 2/5 sam build" -ForegroundColor Cyan
sam build
if ($LASTEXITCODE -ne 0) { throw "sam build failed" }

Write-Host "== 3/5 sam deploy (stack $Stack, $Region, LabRole)" -ForegroundColor Cyan
sam deploy --stack-name $Stack --region $Region --parameter-overrides "JwtSecret=$secret"
if ($LASTEXITCODE -ne 0) { throw "sam deploy failed" }

function Get-Output($key) {
  aws cloudformation describe-stacks --stack-name $Stack --region $Region --query "Stacks[0].Outputs[?OutputKey=='$key'].OutputValue" --output text
}
$apiUrl = Get-Output "ApiUrl"
$webBucket = Get-Output "WebBucketName"
$webUrl = Get-Output "WebsiteUrl"
$table = Get-Output "TableName"

Write-Host "== 4/5 Building and uploading the React app" -ForegroundColor Cyan
Set-Content -Path "frontend/.env.production" -Value "VITE_API_URL=$apiUrl"
Push-Location frontend
npm install --no-audit --no-fund
npm run build
Pop-Location
aws s3 sync frontend/dist "s3://$webBucket" --delete --region $Region

if ($Seed) {
  Write-Host "== 5/5 Seeding categories and demo accounts" -ForegroundColor Cyan
  $env:TABLE_NAME = $table
  $env:AWS_REGION = $Region
  $seedArgs = @("scripts/seed.js", "--aws")
  if ($Demo) { $seedArgs += "--demo" }
  Push-Location backend
  node @seedArgs
  Pop-Location
} else {
  Write-Host "== 5/5 Seed skipped (add -Seed the first time, -Seed -Demo for demo incidents)"
}

Write-Host ""
Write-Host "API      : $apiUrl" -ForegroundColor Green
Write-Host "Web app  : $webUrl" -ForegroundColor Green
Write-Host "Table    : $table"
Write-Host "Dashboard: $(Get-Output 'DashboardUrl')"
