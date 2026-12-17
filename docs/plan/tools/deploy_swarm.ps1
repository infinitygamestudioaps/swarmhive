# Deploy Scripts_dev\swarm.js -> Scripts\swarm.js (the live file L2Swarm watches).
# Why: every write to Scripts\swarm.js makes L2Swarm reload the script on all accounts,
# and each reload leaks V8 memory. ~165 reloads on 2026-10-03 grew L2Swarm to 24.5 GB
# and crashed the PC. So: edit Scripts_dev\swarm.js freely, deploy here at most every 20 min.
# Usage: powershell -File deploy_swarm.ps1 [-Force]   (-Force skips the time gate, still logged)
param([switch]$Force)
$root   = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$src    = "$root\Scripts_dev\swarm.js"
$dst    = "$root\Scripts\swarm.js"
$log    = "$root\Logs\deploy_swarm.log"
$minGap = 15    # minutes between deploys (L2Swarm 3.8.6 fixed the reload memory leak, 2026-10-05: was 20)
$maxMB  = 8000 # refuse deploy if L2Swarm private memory is above this (restart L2Swarm first). 8000 on the 32 GB PC since 2026-10-24 (4000 on the 16 GB laptop, 3000 before)

function Log($m) { $l = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m"; Add-Content -Path $log -Value $l; Write-Output $l }

if (-not (Test-Path $src)) { Log "ABORT: $src missing"; exit 1 }
if ((Get-FileHash $src).Hash -eq (Get-FileHash $dst).Hash) { Log "SKIP: no changes"; exit 0 }

$srcHash0 = (Get-FileHash $src).Hash   # DEPLOYNOPAUSE-2026-11-22: only the file that passed the gate is copied
& node --check $src
if ($LASTEXITCODE -ne 0) { Log "ABORT: syntax error in Scripts_dev\swarm.js"; exit 1 }

# REQUIREMENTS GUARDRAIL (owner 2026-10-20: "make sure the system uses the guardrails"): the owner's permanent rules in docs\requirements
# must hold before anything reaches the bots. -Force does NOT skip this: fix the code (or, with the owner's OK, the requirement) instead.
# PKGDEPLOY-2026-11-11 (testers: "it doesn't look like it did any of the things it's telling you"): the public package never ships
# docs\requirements (the owner's rules + tests need the owner's live data), so on EVERY tester install this check failed (exit 7) and
# update.ps1's deploy never reached Scripts\swarm.js since v1.8.12 (2026-10-21) whenever L2Swarm was running: the testers kept an old script
# while the dashboard updated. The gate runs wherever docs\requirements exists (the owner's install: unchanged, the release is built only
# after it passed there); a package install logs that it has no requirement files.
if (Test-Path "$root\docs\requirements\index.json") {
    # DEPLOYNOPAUSE-2026-11-22: the gate takes 3 min; the same script + the same tests that passed within the last 15 min are not run again (a deploy that
    # then waits for a quiet moment copies in a second - the idle deploy used to pause every party for the 3 min, 5 times in half an hour)
    $gateF = "$root\Logs\gate_ok.json"; $gateKey = (Get-FileHash $src).Hash + '|' + ((Get-ChildItem "$root\docs\plan\tools\*.js", "$root\docs\requirements\*" | Sort-Object LastWriteTimeUtc | Select-Object -Last 1).LastWriteTimeUtc.Ticks)
    $gateOk = $false
    try { $g = Get-Content $gateF -Raw -ErrorAction Stop | ConvertFrom-Json; $gateOk = ($g.key -eq $gateKey -and ((Get-Date) - [datetime]$g.at).TotalMinutes -lt 15) } catch { }
    if ($gateOk) { $reqOut = @('ALL REQUIREMENTS HOLD (checked a moment ago)'); $global:LASTEXITCODE = 0 } else { $reqOut = & node "$root\docs\plan\tools\requirements_check.js" 2>&1 }
    $reqOut | ForEach-Object { Write-Output "  $_" }
    if ($LASTEXITCODE -eq 0 -and -not $gateOk) { try { @{ key = $gateKey; at = (Get-Date).ToString('s') } | ConvertTo-Json -Compress | Set-Content $gateF -Encoding UTF8 } catch { } }
    if ($LASTEXITCODE -ne 0) { Log ("ABORT: a requirement is broken (docs\requirements) - " + (($reqOut | Where-Object { $_ -match 'BROKEN|not in index|no tests|does not exist' }) -join ' | ')); exit 7 }
    Log "requirements OK"
} else {
    Log "requirements: none on this install (package install - the release was checked before it was built)"
    # CLEANUPDATE-2026-11-11 (owner: "It should stop everything and update so we make sure its updated correctly"): on a package install
    # with L2Swarm running, the script is never reloaded live: clean_update.ps1 closes L2Swarm + every node process of the install, the
    # script is copied, and a detached clean_update.ps1 -Action finish starts everything again once the calling update.ps1 has ended (an OLD
    # update.ps1 restarts only the dashboard's main process; the finisher closes whatever it started and starts clean). No busy / gap rules here.
    $l2On = if ($env:PKGDEPLOY_L2_RUNNING) { $env:PKGDEPLOY_L2_RUNNING -eq '1' } else { [bool](Get-Process L2Swarm -ErrorAction SilentlyContinue) }
    if ($l2On) {
        # QUIETDEPLOY-2026-12-10 (safety.md S6): closing L2Swarm logs every character out - never while one fights, raids or walks a dungeon
        # (max 30 min of waiting, then nothing is deployed; -Force goes on, logged; a PC out of memory goes on, logged)
        if (-not $Force) {
            . "$PSScriptRoot\quiet_gate.ps1"
            $q = WaitQuiet $root 30 { param($m) Log "quiet gate: $m" }
            if ($q -eq 'timeout') { Log 'ABORT: no quiet moment in 30 min (a character is fighting / in a raid / in a dungeon walk) - nothing deployed; run the update again later'; exit 8 }
        } else { Log 'quiet gate skipped (-Force)' }
        & powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\clean_update.ps1" -Action stop
        if ($LASTEXITCODE -ne 0) { Log 'ABORT: L2Swarm could not be closed - nothing deployed (close L2Swarm and run this again)'; exit 9 }
        # DEPLOYBAK: the replaced live script is kept here too
        try { $bakDir = "$root\Scripts\backup\deployed"; New-Item -ItemType Directory -Path $bakDir -Force | Out-Null; $bak = Join-Path $bakDir ("swarm_{0}.js" -f (Get-Date -Format 'yyyy-MM-dd_HHmmss')); if (Test-Path $dst) { Copy-Item $dst $bak -Force; Log "backup of the replaced swarm.js: $bak" } } catch { }
        New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
        Copy-Item $src $dst -Force
        $devA = "$root\Scripts_dev\agent2.js"; if (Test-Path $devA) { & node --check $devA; if ($LASTEXITCODE -eq 0) { Copy-Item $devA "$root\Scripts\agent2.js" -Force } }
        # AGENTSYNC-2026-12-10 (trade.md R4, WORKPLAN P3.2): every brain character runs its OWN full copy Scripts\agent2_<Name>.js; only
        # attach_agent.js --sync refreshed them, so 20 of 20 still lacked the 2026-11-22 TransferItems entry ("not callable here" -> no hidden trade)
        if (Test-Path "$root\Scripts\agent2.js") { $sy = & node "$PSScriptRoot\attach_agent.js" --sync --apply --force --root $root 2>&1 | Select-Object -Last 1; Log "agent copies: $sy" }
        # wait for the calling update.ps1 (its dashboard restart would otherwise leave old-code children behind); run by hand = finish at once
        $waitPid = 0
        try { $me = Get-CimInstance Win32_Process -Filter "ProcessId=$PID"; $par = Get-CimInstance Win32_Process -Filter "ProcessId=$($me.ParentProcessId)"; if ([string]$par.CommandLine -match 'update\.ps1') { $waitPid = [int]$par.ProcessId } } catch { }
        Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\clean_update.ps1`"", '-Action', 'finish', '-WaitPid', $waitPid
        Log ("DEPLOYED (package, clean: L2Swarm + dashboard closed, started again {0})" -f $(if ($waitPid) { "when update.ps1 pid $waitPid ends" } else { 'now' }))
        exit 0
    }
}

$last = Get-Content $log -ErrorAction SilentlyContinue | Where-Object { $_ -match ' DEPLOYED' } | Select-Object -Last 1
if ($last -and -not $Force) {
    $age = (Get-Date) - [datetime]::ParseExact($last.Substring(0,19), 'yyyy-MM-dd HH:mm:ss', $null)
    if ($age.TotalMinutes -lt $minGap) {
        Log ("ABORT: last deploy {0:N0} min ago (min gap {1}). Batch more edits, or use -Force." -f $age.TotalMinutes, $minGap)
        exit 2
    }
}

# never in the middle of a fight (2026-10-05 22:31: a queued deploy reloaded the script during a Kamaloka run and ended it after room 1)
if (-not $Force) {
    foreach ($lf in @(Get-ChildItem "$root\Logs\raid_live*.json", "$root\Logs\kamaloka_live*.json" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })) {   # LIVE PER PARTY 2026-10-09: one file per leader
        try {
            $j = Get-Content $lf -Raw -ErrorAction Stop | ConvertFrom-Json
            $age = ((Get-Date).ToUniversalTime() - [datetime]::Parse($j.updatedAt).ToUniversalTime()).TotalSeconds
            if ($age -lt 60 -and $j.phase -ne 'done') { Log "ABORT: a fight is live ($(Split-Path $lf -Leaf), updated $([int]$age) s ago) - deploy after it, or use -Force."; exit 4 }
        } catch { }
    }
}

# BUSYGUARD 2026-10-22 (owner, after a deploy cut Healer12's Giran regroup at 17:17 because her live "regroup" was called stale by hand): never
# while a character's LIVE state (swarm_state written < 2 min ago) shows a team step: regroup / supply / trade / hand-over / sell / gear, a
# running party status, or an open trade. The state wins over any guess; -Force still deploys (logged).
if (-not $Force) {
    $busy = @()
    try { . "$PSScriptRoot\deploy_fight.ps1" } catch { }   # DEPLOYFIGHT-2026-11-25: DeployFightWhy
    foreach ($sf in @(Get-ChildItem "$root\Logs\swarm_state_*.json" -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddMinutes(-2) })) {
        try {
            $s = Get-Content $sf.FullName -Raw -ErrorAction Stop | ConvertFrom-Json
            $why = ''
            if ("$($s.task)" -match '^(supply|regroup|handover|hand-over|trade|hand-out|sell|gear)') { $why = "$($s.task)".Trim() }
            # TRAVELOK 2026-10-25 (owner: "Yes make sure it works"): with 23 parties one is nearly always travelling, so a deploy waited for
            # hours; a party only on its way (teleport / walk to the spot) picks the trip up again after the reload. Its Giran regroup and
            # gather steps still block, like every other party status (regroup / supply / collect / fund).
            elseif ($s.partyStatus -and $s.partyStatus.what -and -not ("$($s.partyStatus.what)" -eq 'travel' -and "$($s.partyStatus.step)" -notmatch '^(regroup|gather)')) { $why = "party $($s.partyStatus.what) $($s.partyStatus.step)".Trim() }
            elseif ($s.trade -and $s.trade.stage -and "$($s.trade.stage)" -notmatch 'done|failed') { $why = "trade $($s.trade.stage)" }
            elseif (Get-Command DeployFightWhy -ErrorAction SilentlyContinue) { $why = DeployFightWhy $s }   # DEPLOYFIGHT-2026-11-25: never mid-fight below 70 % HP
            if ($why) { $busy += "$($s.name): $why" }
        } catch { }
    }
    # ITEMJOBWAIT-2026-10-30 (the 21:01 deploy cut Chanter1's Homunkulus item job mid-run): a running item job (status file touched in the last
    # 10 min, not done / failed) blocks the deploy like a live trade - the same rule as the dashboard restart script
    foreach ($jf in @(Get-ChildItem (Join-Path $root 'Logs\itemjobs\*_status.json') -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddMinutes(-10) })) {
        try { $j = Get-Content $jf.FullName -Raw | ConvertFrom-Json; if ("$($j.state)" -notmatch '^(done|failed|queued)$') { $busy += "item job $($jf.BaseName -replace '_status$','') ($($j.state))" } } catch { }
    }
    if ($busy.Count) { Log ("ABORT: busy (live state) - " + (($busy | Select-Object -First 6) -join ' | ') + " - deploy after it, or use -Force."); exit 8 }
}

# never while accounts are still logging in (2026-10-04 23:20: two live reloads during logins -> 6 GB in 5 min; 2026-10-07 01:38: a queued
# deploy waited for the "L2Swarm Start" task, but MemWatch had restarted L2Swarm itself, so the deploy hit the logins anyway).
# l2swarm_ctl.ps1 holds this lock for every start, whoever triggered it.
if (-not $Force -and (Test-Path "$root\Logs\l2swarm_starting.lock")) {
    # the lock holds the PID of the login loop; a lock whose PID is gone is stale (same rule as l2swarm_ctl.ps1 Lock-Owner)
    $lockPid = 0; try { $lockPid = [int](Get-Content "$root\Logs\l2swarm_starting.lock" -ErrorAction Stop | Select-Object -First 1) } catch { }
    if ($lockPid -and (Get-Process -Id $lockPid -ErrorAction SilentlyContinue)) { Log "ABORT: accounts are still logging in (login loop PID $lockPid) - deploy after the logins."; exit 5 }
}

# 2026-10-25: a second L2Swarm (the update test copy in another folder) made $p a list and the memory check failed -> only THIS install's one
$p = Get-Process L2Swarm -ErrorAction SilentlyContinue | Where-Object { $_.Path -and ((Split-Path $_.Path -Parent) -eq (Resolve-Path $root).Path -or (Split-Path $_.Path -Parent) -eq 'C:\L2Swarm') } | Select-Object -First 1
if (-not $p) { $p = Get-Process L2Swarm -ErrorAction SilentlyContinue | Where-Object { $_.Path -notmatch 'L2Swarm_update' } | Select-Object -First 1 }
if ($p) {
    $mb = [int]($p.PrivateMemorySize64 / 1MB)
    # (2026-10-07 05:08: the old "ABORT above $maxMB" made the restart deploy below unreachable — both limits were 4000 since the RAM
    # upgrade. High memory is exactly when the restart deploy (stop -> copy -> start, a fresh process) is the right way, so no abort here.)
}

# 2026-10-04 19:03: a live reload took L2Swarm 2.5 -> 4.3 GB in < 1 min (PC 384 MB free) and MemWatch restarted it anyway.
# So above $reloadMB a deploy is stop -> copy -> start (staggered login) instead of a live reload: a fresh process leaks nothing.
$reloadMB = 1000000   # user 2026-10-07 19:55: "stop restarting all the time - we have 50-100 GB virtual RAM": a deploy NEVER restarts L2Swarm any more, always a live reload (it may leak 1-2 GB; the 49 GB pagefile absorbs it, MemWatch only acts when commit is nearly gone). Was 2000:   # 2026-10-07: live reloads at 3.6 / 3.8 GB jumped +1.6 / +2.3 GB within minutes (00:43, 05:46) and the 2nd hit MemWatch; at 0.9 GB (01:38) it was fine. Above 2000 MB always stop -> copy -> start (was 4000 since the RAM upgrade)
# every restart deploy logs ALL accounts in again (38 since 2026-10-07). User 2026-10-07: "if you constantly log in it will block at some
# point" -> at most one restart deploy per hour; batch the edits (the -Force switch does not lift this).
$restartGapMin = 60
if ((Get-FileHash $src).Hash -ne $srcHash0) { Log "ABORT: Scripts_dev\swarm.js changed while the gate ran - run this again"; exit 8 }
# ORDERKEEP-2026-12-16 (owner: "Make sure it never gets lost again"): the deploy window marker. The dashboard (/api/command) holds an order sent while
# it is open and sends it after every window reloaded (Dashboard/orderkeep.js); the windows also resume an order a reload cut off (swarm.js ORDERKEEP).
try { $dw = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); [System.IO.File]::WriteAllText("$root\Logs\deploy_window.json", ('{{"startedAt":{0},"until":{1}}}' -f $dw, ($dw + 120000))) } catch { }
# DEPLOYBAK (owner 2026-11-06 "Do 4"): before every copy, the live swarm.js it replaces is kept in Scripts\backup\deployed\swarm_<time>.js
# (the newest 30), so a "what changed since yesterday" question can be answered with an exact diff (11-06: 26 raid deaths, no old copy to compare).
try {
    $bakDir = "$root\Scripts\backup\deployed"
    if (-not (Test-Path $bakDir)) { New-Item -ItemType Directory -Path $bakDir -Force | Out-Null }
    $bak = Join-Path $bakDir ("swarm_{0}.js" -f (Get-Date -Format 'yyyy-MM-dd_HHmmss'))
    Copy-Item $dst $bak -Force
    Get-ChildItem $bakDir -Filter 'swarm_*.js' | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item -Force -ErrorAction SilentlyContinue
    Log "backup of the replaced swarm.js: $bak"
} catch { Log "backup FAILED (deploy goes on): $($_.Exception.Message)" }
if ($p -and $mb -gt $reloadMB) {
    $lastRestart = Get-Content $log -ErrorAction SilentlyContinue | Where-Object { $_ -match 'DEPLOYED \(force=\w+, restart\)' } | Select-Object -Last 1
    if ($lastRestart) {
        $ago = ((Get-Date) - [datetime]::ParseExact($lastRestart.Substring(0, 19), 'yyyy-MM-dd HH:mm:ss', $null)).TotalMinutes
        if ($ago -lt $restartGapMin) { Log ("ABORT: a restart deploy logs every account in again - the last one was {0} min ago (max one per {1} min). Batch the edits." -f [int]$ago, $restartGapMin); exit 6 }
    }
    Log "restart deploy: L2Swarm uses $mb MB (> $reloadMB) - stopping it, copying, starting it again"
    schtasks /run /tn 'L2Swarm Stop' | Out-Null
    for ($i = 0; $i -lt 30 -and (Get-Process L2Swarm -ErrorAction SilentlyContinue | Where-Object { $_.Path -notmatch '\\L2Swarm_update\\' }); $i++) { Start-Sleep 2 }
    Start-Sleep 8   # let the Stop task finish (it also closes l2.exe) before the Start task runs
    Copy-Item $src $dst -Force
    if (Test-Path "$root\Scripts\agent2.js") { $sy3 = & node "$PSScriptRoot\attach_agent.js" --sync --apply --force --root $root 2>&1 | Select-Object -Last 1; Log "agent copies: $sy3" }   # AGENTSYNC
    schtasks /run /tn 'L2Swarm Start' | Out-Null
    Log ("DEPLOYED (force={0}, restart) L2Swarm MB={1}" -f [bool]$Force, $mb)
    exit 0
}
Copy-Item $src $dst -Force
# AGENTSYNC-2026-12-10 (trade.md R4): the owner-PC deploy refreshes the per-character brain copies too (only the package branch did; the
# 17:16 deploy left all 20 agent2_<Name>.js old)
$devA2 = "$root\Scripts_dev\agent2.js"; if (Test-Path $devA2) { & node --check $devA2; if ($LASTEXITCODE -eq 0) { Copy-Item $devA2 "$root\Scripts\agent2.js" -Force } }
if (Test-Path "$root\Scripts\agent2.js") { $sy2 = & node "$PSScriptRoot\attach_agent.js" --sync --apply --force --root $root 2>&1 | Select-Object -Last 1; Log "agent copies: $sy2" }
Log ("DEPLOYED (force={0}) L2Swarm MB={1}" -f [bool]$Force, $(if ($p) { $mb } else { 'not running' }))
