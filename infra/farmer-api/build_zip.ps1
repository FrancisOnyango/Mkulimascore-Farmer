Add-Type -Assembly 'System.IO.Compression.FileSystem'
$cwd = "C:\Users\FRANC\Pictures\Mkulima\infra\farmer-api"
$zip = Join-Path $cwd "handler.zip"
if (Test-Path $zip) { Remove-Item $zip }
$archive = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
$files = Get-ChildItem -Path $cwd -Recurse -File | Where-Object {
    $rel = $_.FullName.Substring($cwd.Length + 1)
    $rel -notmatch '__pycache__' -and
    $rel -notmatch '\.pyc$' -and
    $rel -notmatch 'handler\.zip' -and
    $rel -notmatch 'env\.json' -and
    $rel -notmatch 'build_zip\.ps1' -and
    $rel -notmatch 'test_insights\.ps1' -and
    $rel -notmatch 'check_logs\.ps1' -and
    $rel -notmatch 'lambda_env_update\.json' -and
    $rel -notmatch '\.ps1$' -and
    $rel -notmatch 'role-policy\.json' -and
    $rel -notmatch 'trust-policy\.json' -and
    $rel -notmatch 'route53.*\.json' -and
    $rel -notmatch 'cloudfront.*\.json' -and
    $rel -notmatch '_seed_params\.json' -and
    $rel -notmatch 'seed_knowledge.*\.py$' -and
    $rel -notmatch 'merge_corpus\.py$' -and
    $rel -notmatch 'verify\.ps1$'
}
foreach ($file in $files) {
    $entryName = $file.FullName.Substring($cwd.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $entryName) | Out-Null
    Write-Host "  + $entryName"
}
$archive.Dispose()
Write-Host "Done: $zip ($($files.Count) files)"
