$BASE = "https://v27oclbqdpqr576iubuqxdumpy0qlviw.lambda-url.us-east-1.on.aws"

# 1. Health
Write-Host "=== 1. Health ===" -ForegroundColor Cyan
$h = Invoke-RestMethod -Method GET -Uri "$BASE/api/v1/farmer/ask-mkulima/health"
Write-Host "  provider=$($h.provider)  model=$($h.model)  status=$($h.status)"
if ($h.provider -eq "bedrock") { Write-Host "  PASS provider=bedrock" -ForegroundColor Green }
else { Write-Host "  FAIL expected bedrock got $($h.provider)" -ForegroundColor Red }

# 2. Auth
Write-Host ""
Write-Host "=== 2. Auth ===" -ForegroundColor Cyan
$r1 = Invoke-RestMethod -Method POST -Uri "$BASE/api/v1/farmer/auth/otp/request" `
    -ContentType "application/json" -Body '{"phone":"0712345678"}'
$body2 = "{`"challengeId`":`"$($r1.challengeId)`",`"code`":`"246810`"}"
$r2 = Invoke-RestMethod -Method POST -Uri "$BASE/api/v1/farmer/auth/otp/verify" `
    -ContentType "application/json" -Body $body2
$token = $r2.access_token
$headers = @{ Authorization = "Bearer $token" }
Write-Host "  msid=$($r2.msid)  token_len=$($token.Length)"

# 3. Insights first call
Write-Host ""
Write-Host "=== 3. Insights first call ===" -ForegroundColor Cyan
$t0 = Get-Date
$r3 = Invoke-RestMethod -Method GET -Uri "$BASE/api/v1/farmer/insights" -Headers $headers
$e1 = [math]::Round(((Get-Date) - $t0).TotalSeconds, 2)
Write-Host "  duration=${e1}s  count=$($r3.insights.Count)"
foreach ($i in $r3.insights) {
    Write-Host "  [$($i.kind)][$($i.tone)] $($i.title)"
    Write-Host "    value: $($i.value)"
    Write-Host "    explanation: $($i.explanation)"
    if ($i.action) { Write-Host "    action: $($i.action)" }
}
if ($r3.insights.Count -gt 0) { Write-Host "  PASS got insights" -ForegroundColor Green }
else { Write-Host "  FAIL zero insights" -ForegroundColor Red }

# 4. Insights second call (cache)
Write-Host ""
Write-Host "=== 4. Insights second call (cache) ===" -ForegroundColor Cyan
$t1 = Get-Date
$r4 = Invoke-RestMethod -Method GET -Uri "$BASE/api/v1/farmer/insights" -Headers $headers
$e2 = [math]::Round(((Get-Date) - $t1).TotalSeconds, 2)
Write-Host "  duration=${e2}s  count=$($r4.insights.Count)"
$ids1 = ($r3.insights | ForEach-Object { $_.id }) -join ","
$ids2 = ($r4.insights | ForEach-Object { $_.id }) -join ","
if ($ids1 -eq $ids2) { Write-Host "  PASS same IDs (cache hit)" -ForegroundColor Green }
else { Write-Host "  WARN different IDs (regenerated)" -ForegroundColor Yellow }
if ($e2 -lt 2.0) { Write-Host "  PASS second call fast ($e2 s)" -ForegroundColor Green }
else { Write-Host "  WARN slow second call: $e2 s" -ForegroundColor Yellow }

# 5. Schema check
Write-Host ""
Write-Host "=== 5. Schema ===" -ForegroundColor Cyan
$validKinds = @("farm","enterprise","geo","financial")
$validTones = @("positive","neutral","attention")
$allOk = $true
foreach ($i in $r3.insights) {
    $ok = $i.id -and $i.title -and $i.value -and $i.explanation -and
          ($validKinds -contains $i.kind) -and ($validTones -contains $i.tone) -and
          $i.sourceLabel -and $i.updatedAt
    if ($ok) { Write-Host "  OK: $($i.title)" -ForegroundColor Green }
    else { Write-Host "  FAIL: $($i | ConvertTo-Json -Depth 1)" -ForegroundColor Red; $allOk = $false }
}
if ($allOk) { Write-Host "  PASS all schema fields present" -ForegroundColor Green }
