$BASE = "https://v27oclbqdpqr576iubuqxdumpy0qlviw.lambda-url.us-east-1.on.aws"

$r1 = Invoke-RestMethod -Method POST -Uri "$BASE/api/v1/farmer/auth/otp/request" `
    -ContentType "application/json" -Body '{"phone":"0712345678"}'
$challengeId = $r1.challengeId
Write-Host "ChallengeId: $challengeId"

$body2 = "{`"challengeId`":`"$challengeId`",`"code`":`"246810`"}"
$r2 = Invoke-RestMethod -Method POST -Uri "$BASE/api/v1/farmer/auth/otp/verify" `
    -ContentType "application/json" -Body $body2
$token = $r2.access_token
Write-Host "Token obtained, length $($token.Length)"

$headers = @{ Authorization = "Bearer $token" }
Write-Host "Calling /api/v1/farmer/insights ..."
$r3 = Invoke-RestMethod -Method GET -Uri "$BASE/api/v1/farmer/insights" -Headers $headers
$ins = $r3.insights
Write-Host "Insights count: $($ins.Count)"
foreach ($i in $ins) {
    Write-Host "  [$($i.tone)] [$($i.kind)] $($i.title) | $($i.value)"
    Write-Host "    $($i.explanation)"
}
