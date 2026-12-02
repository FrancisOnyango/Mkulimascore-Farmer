################################################################################
# MkulimaScore Farmer API - Full end-to-end test for two farmers
#
# Covers: sign-up -> bootstrap -> passport -> farms -> enterprises -> EO/soil/crops
#         -> submit (planting, production, sale, cost, correction)
#         -> financial-products -> insights -> ask-mkulima
#
# Usage:  pwsh -File e2e_two_farmers.ps1
################################################################################

$BASE = "https://v27oclbqdpqr576iubuqxdumpy0qlviw.lambda-url.us-east-1.on.aws"
$OTP  = "246810"

$FARMERS = @(
    @{ phone = "0712345678"; name = "Kamau Mwangi" },
    @{ phone = "0722345679"; name = "Wanjiru Njoroge" }
)

$script:pass = 0
$script:fail = 0
$script:warn = 0

function Pass($msg)  { Write-Host "  PASS $msg" -ForegroundColor Green;  $script:pass++ }
function Fail($msg)  { Write-Host "  FAIL $msg" -ForegroundColor Red;    $script:fail++ }
function Warn($msg)  { Write-Host "  WARN $msg" -ForegroundColor Yellow; $script:warn++ }
function Step($msg)  { Write-Host "" ; Write-Host "=== $msg ===" -ForegroundColor Cyan }
function Info($msg)  { Write-Host "  $msg" -ForegroundColor Gray }

function Invoke-Post($url, $obj, $hdrs = @{}) {
    $json = $obj | ConvertTo-Json -Depth 10 -Compress
    return Invoke-RestMethod -Method POST -Uri $url `
        -ContentType "application/json" `
        -Body $json `
        -Headers $hdrs
}

function Invoke-Get($url, $hdrs = @{}) {
    return Invoke-RestMethod -Method GET -Uri $url -Headers $hdrs
}

function New-OpId { return [System.Guid]::NewGuid().ToString() }

################################################################################
# 0. Health
################################################################################
Step "0. Health"
try {
    $h = Invoke-Get "$BASE/health"
    Info "status=$($h.status)"
    if ($h.status -eq "ok" -or $h.status -eq "healthy") { Pass "health ok" }
    else { Warn "unexpected status $($h.status)" }
} catch { Fail "health: $_" }

$sessions = @()

foreach ($farmer in $FARMERS) {
    $phone = $farmer.phone
    $fname = $farmer.name

    Write-Host ""
    Write-Host ("=" * 72) -ForegroundColor DarkGreen
    Write-Host "  FARMER: $fname  ($phone)" -ForegroundColor DarkGreen
    Write-Host ("=" * 72) -ForegroundColor DarkGreen

    $tok   = $null
    $hdr   = @{}
    $msid  = $null
    $farmId = $null
    $entId  = $null

    # -------------------------------------------------------------------
    # 1. Sign up
    # -------------------------------------------------------------------
    Step "1. Sign up - OTP request"
    $cid = $null
    try {
        $r1  = Invoke-Post "$BASE/api/v1/farmer/auth/otp/request" @{ phone = $phone }
        $cid = $r1.challengeId
        Info "challengeId=$cid"
        if ($cid) { Pass "OTP requested" } else { Fail "no challengeId" }
    } catch { Fail "otp/request: $_" }

    if (-not $cid) { continue }

    Step "1b. OTP verify"
    try {
        $r2  = Invoke-Post "$BASE/api/v1/farmer/auth/otp/verify" @{
            challengeId = $cid
            code        = $OTP
        }
        $tok  = $r2.access_token
        $msid = $r2.msid
        $hdr  = @{ Authorization = "Bearer $tok" }
        $tlen = $tok.Length
        Info "msid=$msid  token_len=$tlen"
        if ($tok -and $msid) { Pass "auth OK" } else { Fail "missing token or msid" }
    } catch { Fail "otp/verify: $_" }

    if (-not $tok) { continue }

    # -------------------------------------------------------------------
    # 2. Bootstrap
    # -------------------------------------------------------------------
    Step "2. Bootstrap"
    try {
        $boot = Invoke-Get "$BASE/api/v1/farmer/bootstrap" $hdr
        $fc   = $boot.feature_flags.Count
        Info "msid=$($boot.msid)  features=$fc"
        if ($boot.msid) { Pass "bootstrap msid present" } else { Warn "no msid in bootstrap" }
    } catch { Fail "bootstrap: $_" }

    # -------------------------------------------------------------------
    # 3. Passport
    # -------------------------------------------------------------------
    Step "3. Passport"
    try {
        $pp = Invoke-Get "$BASE/api/v1/farmer/passport" $hdr
        Info "name=$($pp.displayName)  location=$($pp.location)  verified=$($pp.identityVerified)"
        if ($pp.msid -or $pp.id) { Pass "passport returned" } else { Warn "passport missing id" }
    } catch { Fail "passport: $_" }

    # -------------------------------------------------------------------
    # 4. Farms
    # -------------------------------------------------------------------
    Step "4. Farms"
    try {
        $farmsR = Invoke-Get "$BASE/api/v1/farmer/farms" $hdr
        $fl = if ($farmsR -is [array]) { $farmsR } else { $farmsR.farms }
        $fc = if ($fl) { $fl.Count } else { 0 }
        Info "farm count=$fc"
        if ($fc -gt 0) {
            $farmId = $fl[0].id
            Info "primary farm id=$farmId  name=$($fl[0].name)"
            Pass "farms returned ($fc)"
        } else { Warn "no farms for this farmer" }
    } catch { Fail "farms: $_" }

    if ($farmId) {
        try {
            $f1 = Invoke-Get "$BASE/api/v1/farmer/farms/$farmId" $hdr
            Info "area=$($f1.reportedArea)  mappingState=$($f1.mappingState)"
            Pass "farm detail OK"
        } catch { Fail "farm detail: $_" }
    }

    # -------------------------------------------------------------------
    # 5. Enterprises
    # -------------------------------------------------------------------
    Step "5. Enterprises"
    try {
        $entR = Invoke-Get "$BASE/api/v1/farmer/enterprises" $hdr
        $el = if ($entR -is [array]) { $entR } else { $entR.enterprises }
        $ec = if ($el) { $el.Count } else { 0 }
        Info "enterprise count=$ec"
        if ($ec -gt 0) {
            $entId = $el[0].id
            Info "primary enterprise id=$entId  sector=$($el[0].sector)"
            Pass "enterprises returned ($ec)"
        } else { Warn "no enterprises" }
    } catch { Fail "enterprises: $_" }

    # -------------------------------------------------------------------
    # 6a. Crops (EO readiness)
    # -------------------------------------------------------------------
    Step "6a. Crops (EO readiness)"
    try {
        $cropsR = Invoke-Get "$BASE/api/v1/farmer/crops" $hdr
        $cl = if ($cropsR -is [array]) { $cropsR } else { $cropsR.crops }
        $cc = if ($cl) { $cl.Count } else { 0 }
        Info "crop indicators=$cc"
        foreach ($c in $cl) {
            Info "  crop=$($c.cropName)  conditionClass=$($c.conditionClass)  ndvi=$($c.ndvi)"
        }
        if ($cc -gt 0) { Pass "crop EO data returned ($cc)" } else { Warn "no crop indicators" }
    } catch { Fail "crops: $_" }

    # -------------------------------------------------------------------
    # 6b. Soil
    # -------------------------------------------------------------------
    Step "6b. Soil"
    try {
        $soilR = Invoke-Get "$BASE/api/v1/farmer/soil" $hdr
        $sl = if ($soilR -is [array]) { $soilR } else { $soilR.soilProfiles }
        $sc2 = if ($sl) { $sl.Count } else { 0 }
        Info "soil profiles=$sc2"
        foreach ($s in $sl) {
            Info "  farm=$($s.farmId)  ph=$($s.ph.value)  oc=$($s.organicCarbon.value)"
        }
        Pass "soil endpoint OK ($sc2 profiles)"
    } catch { Fail "soil: $_" }

    # -------------------------------------------------------------------
    # 6c. Water / irrigation
    # -------------------------------------------------------------------
    Step "6c. Water / irrigation"
    try {
        $waterR = Invoke-Get "$BASE/api/v1/farmer/water" $hdr
        $wc = if ($waterR -is [array]) { $waterR.Count } else { 1 }
        Pass "water endpoint OK"
        Info "water items=$wc"
    } catch { Fail "water: $_" }

    # -------------------------------------------------------------------
    # 7a. Submit - planting
    # -------------------------------------------------------------------
    Step "7a. Submit - FARMER_PLANTING_SUBMITTED"
    try {
        $now = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
        $rp  = Invoke-Post "$BASE/api/v1/farmer/submissions" @{
            operation_id   = (New-OpId)
            operation_type = "FARMER_PLANTING_SUBMITTED"
            source         = "FARMER_SELF_SERVICE"
            payload        = @{
                enterprise_id = $entId
                farm_id       = $farmId
                area          = 2.5
                area_unit     = "acres"
                variety       = "H614D"
                occurred_at   = $now
                note          = "E2E test planting"
            }
        } $hdr
        Info "status=$($rp.status)  operationId=$($rp.operationId)  coreEventId=$($rp.coreEventId)"
        if ($rp.status -eq "ACCEPTED" -or $rp.operationId) { Pass "planting submitted" }
        else { Warn "unexpected planting response: $($rp | ConvertTo-Json -Compress)" }
    } catch { Fail "planting: $_" }

    # -------------------------------------------------------------------
    # 7b. Submit - production
    # -------------------------------------------------------------------
    Step "7b. Submit - FARMER_PRODUCTION_SUBMITTED"
    try {
        $now = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
        $rr  = Invoke-Post "$BASE/api/v1/farmer/submissions" @{
            operation_id   = (New-OpId)
            operation_type = "FARMER_PRODUCTION_SUBMITTED"
            source         = "FARMER_SELF_SERVICE"
            payload        = @{
                enterprise_id = $entId
                farm_id       = $farmId
                quantity      = 18.0
                unit          = "bags_90kg"
                season        = "long_rains_2026"
                occurred_at   = $now
                note          = "E2E test production record"
            }
        } $hdr
        Info "status=$($rr.status)  operationId=$($rr.operationId)"
        if ($rr.status -eq "ACCEPTED" -or $rr.operationId) { Pass "production submitted" }
        else { Warn "unexpected production response" }
    } catch { Fail "production: $_" }

    # -------------------------------------------------------------------
    # 7c. Submit - sale
    # -------------------------------------------------------------------
    Step "7c. Submit - FARMER_SALE_SUBMITTED"
    try {
        $now = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
        $rs  = Invoke-Post "$BASE/api/v1/farmer/submissions" @{
            operation_id   = (New-OpId)
            operation_type = "FARMER_SALE_SUBMITTED"
            source         = "FARMER_SELF_SERVICE"
            payload        = @{
                enterprise_id  = $entId
                farm_id        = $farmId
                quantity       = 10.0
                unit           = "bags_90kg"
                price_per_unit = 3200
                currency       = "KES"
                buyer          = "NCPB"
                occurred_at    = $now
                note           = "E2E test sale"
            }
        } $hdr
        Info "status=$($rs.status)  operationId=$($rs.operationId)"
        if ($rs.status -eq "ACCEPTED" -or $rs.operationId) { Pass "sale submitted" }
        else { Warn "unexpected sale response" }
    } catch { Fail "sale: $_" }

    # -------------------------------------------------------------------
    # 7d. Submit - cost (inputs)
    # -------------------------------------------------------------------
    Step "7d. Submit - FARMER_COST_SUBMITTED"
    try {
        $now = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
        $rc  = Invoke-Post "$BASE/api/v1/farmer/submissions" @{
            operation_id   = (New-OpId)
            operation_type = "FARMER_COST_SUBMITTED"
            source         = "FARMER_SELF_SERVICE"
            payload        = @{
                enterprise_id = $entId
                farm_id       = $farmId
                cost_type     = "fertilizer"
                amount        = 4500
                currency      = "KES"
                occurred_at   = $now
                note          = "E2E test input cost - DAP 50kg bag"
            }
        } $hdr
        Info "status=$($rc.status)  operationId=$($rc.operationId)"
        if ($rc.status -eq "ACCEPTED" -or $rc.operationId) { Pass "cost submitted" }
        else { Warn "unexpected cost response" }
    } catch { Fail "cost: $_" }

    # -------------------------------------------------------------------
    # 7e. Submit - correction
    # -------------------------------------------------------------------
    Step "7e. Submit - FARMER_CORRECTION_SUBMITTED"
    try {
        $rcr = Invoke-Post "$BASE/api/v1/farmer/submissions" @{
            operation_id   = (New-OpId)
            operation_type = "FARMER_CORRECTION_SUBMITTED"
            source         = "FARMER_SELF_SERVICE"
            payload        = @{
                field   = "farm_area"
                current = "2.5 acres"
                correct = "3.0 acres"
                reason  = "Remeasured with GPS"
                note    = "E2E test correction"
            }
        } $hdr
        Info "status=$($rcr.status)  operationId=$($rcr.operationId)"
        if ($rcr.status -eq "ACCEPTED" -or $rcr.operationId) { Pass "correction submitted" }
        else { Warn "unexpected correction response" }
    } catch { Fail "correction: $_" }

    # -------------------------------------------------------------------
    # 8. Financial products
    # -------------------------------------------------------------------
    Step "8. Financial products"
    try {
        $fpR = Invoke-Get "$BASE/api/v1/farmer/financial-products" $hdr
        $fpl = if ($fpR -is [array]) { $fpR } else { $fpR.products }
        $fpc = if ($fpl) { $fpl.Count } else { 0 }
        Info "products=$fpc"
        foreach ($p in $fpl) {
            Info "  [$($p.type)] $($p.name)  provider=$($p.provider)"
        }
        Pass "financial-products OK ($fpc products)"
    } catch { Fail "financial-products: $_" }

    # -------------------------------------------------------------------
    # 9. Insights
    # -------------------------------------------------------------------
    Step "9. Insights"
    try {
        $t0  = Get-Date
        $ins = Invoke-Get "$BASE/api/v1/farmer/insights" $hdr
        $ms  = [math]::Round(((Get-Date) - $t0).TotalMilliseconds)
        $il  = if ($ins -is [array]) { $ins } else { $ins.insights }
        $ic  = if ($il) { $il.Count } else { 0 }
        Info "count=$ic  latency=${ms}ms"
        foreach ($i in $il) {
            Info "  [$($i.kind)][$($i.tone)] $($i.title) | $($i.value)"
        }
        if ($ic -gt 0) { Pass "insights returned ($ic)" }
        else { Warn "zero insights" }
    } catch { Fail "insights: $_" }

    # -------------------------------------------------------------------
    # 10. Ask Mkulima
    # -------------------------------------------------------------------
    Step "10. Ask Mkulima - health"
    try {
        $askH = Invoke-Get "$BASE/api/v1/farmer/ask-mkulima/health" $hdr
        Info "provider=$($askH.provider)  model=$($askH.model)  status=$($askH.status)"
        if ($askH.status -eq "healthy") { Pass "ask-mkulima health OK" }
        else { Warn "ask-mkulima status: $($askH.status)" }
    } catch { Fail "ask-mkulima health: $_" }

    Step "10b. Ask Mkulima - question"
    try {
        $t1   = Get-Date
        $askR = Invoke-Post "$BASE/api/v1/farmer/ask-mkulima" @{
            question = "What should I do about my crop given the recent weather?"
            screen   = "insights"
            farmId   = $farmId
        } $hdr
        $ms2  = [math]::Round(((Get-Date) - $t1).TotalMilliseconds)
        Info "latency=${ms2}ms  intent=$($askR.metadata.intent)"
        $tlen = $askR.text.Length
        $prev = $askR.text.Substring(0, [Math]::Min(100, $tlen))
        Info "response: $prev ..."
        if ($askR.text) { Pass "ask-mkulima responded" }
        else { Warn "empty response" }
    } catch { Fail "ask-mkulima: $_" }

    $sessions += @{ phone = $phone; msid = $msid; name = $fname }
}

################################################################################
# Summary
################################################################################
Write-Host ""
Write-Host ("=" * 72) -ForegroundColor White
Write-Host "  SUMMARY" -ForegroundColor White
Write-Host ("=" * 72) -ForegroundColor White
foreach ($s in $sessions) {
    Info "$($s.name) ($($s.phone))  msid=$($s.msid)"
}
Write-Host ""
$p = $script:pass
$w = $script:warn
$f = $script:fail
Write-Host "  PASS: $p   WARN: $w   FAIL: $f" -ForegroundColor $(
    if ($f -gt 0) { "Red" } elseif ($w -gt 0) { "Yellow" } else { "Green" }
)
if ($f -gt 0) {
    Write-Host "  Result: FAILED ($f failures)" -ForegroundColor Red
    exit 1
} else {
    Write-Host "  Result: OK" -ForegroundColor Green
}
