$start = [DateTimeOffset]::UtcNow.AddMinutes(-5).ToUnixTimeMilliseconds()
$result = aws logs filter-log-events `
    --region us-east-1 `
    --profile mkulimascore-prod `
    --log-group-name '/aws/lambda/mkulima-farmer-staging-api' `
    --start-time $start `
    --query 'events[*].message' `
    --output text 2>&1
$result | Select-Object -First 60
