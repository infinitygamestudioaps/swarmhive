# QUIETDEPLOY-2026-12-10 (safety.md S6; memory 2026-11-25: Spoiler11 died 17 s after a deploy reloaded his script mid-fight): ONE rule for every
# deploy, L2Swarm restart (the tester updater closes L2Swarm) and dashboard restart: wait for a QUIET moment. Busy = any living character
# (its Logs\swarm_state_<name>.json written in the last 2 min) that
#   - is in combat (combat stance; any HP - DEPLOYFIGHT 2026-11-25 only stopped below 70 %),
#   - is escaping from a fight,
#   - is in a raid / boss clear / mission (mode raid, prep, raidclear, mission),
#   - walks a dungeon room by room (its route has a dungeon),
# or a raid / Kamaloka live file updated in the last 60 s that is not done.
# Exception (memwatch.md R1): the PC is really out of memory (< $QuietMinFreeMB MB free): waiting would lose everything - it says so and goes.
# Dot-source:  . "$PSScriptRoot\quiet_gate.ps1"   then QuietWhy $state / QuietBusy $root / WaitQuiet $root $maxMin $sayBlock
# Test: docs/plan/tools/test_quietdeploy.js (runs these functions through PowerShell on made-up state files).
$QuietMinFreeMB = 300
$QuietStateAgeMin = 2

function QuietWhy($s) {
    if (-not $s -or $s.dead) { return '' }
    $hp = 0.0; try { $hp = [double]$s.hp } catch { $hp = 0.0 }
    if ($s.combat) { return "fighting at $([math]::Round($hp)) % HP" }
    if ($s.escape -and $s.escape.on) { return 'escaping from a fight' }   # (escape stays in the state 2 min after it ended: only .on counts)
    if ("$($s.mode)" -match '^(raid|prep|raidclear|mission)$') { return "in a $($s.mode)" }
    if ($s.route -and $s.route.dungeon) {
        # a room-by-room walk republishes its route every leg; one not touched for 2 min is over (the state keeps the last one)
        $ra = 1e9; try { $ra = ((Get-Date).ToUniversalTime() - [datetime]::Parse("$($s.route.at)").ToUniversalTime()).TotalSeconds } catch { }
        if ($ra -lt 120) { return "walking $($s.route.dungeon) room by room" }
    }
    return ''
}

function QuietFreeMB {
    try { return [int]((Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).FreePhysicalMemory / 1024) } catch { return 999999 }
}

# every busy reason right now ("Name: why"), empty = quiet
function QuietBusy($root) {
    $busy = @()
    foreach ($sf in @(Get-ChildItem (Join-Path $root 'Logs\swarm_state_*.json') -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddMinutes(-$QuietStateAgeMin) })) {
        try { $s = Get-Content $sf.FullName -Raw -ErrorAction Stop | ConvertFrom-Json; $w = QuietWhy $s; if ($w) { $busy += "$($s.name): $w" } } catch { }
    }
    foreach ($lf in @(Get-ChildItem (Join-Path $root 'Logs\raid_live*.json'), (Join-Path $root 'Logs\kamaloka_live*.json') -ErrorAction SilentlyContinue)) {
        try {
            $j = Get-Content $lf.FullName -Raw -ErrorAction Stop | ConvertFrom-Json
            $age = ((Get-Date).ToUniversalTime() - [datetime]::Parse($j.updatedAt).ToUniversalTime()).TotalSeconds
            if ($age -lt 60 -and $j.phase -ne 'done') { $busy += "$($lf.BaseName) live" }
        } catch { }
    }
    return ,$busy
}

# waits (5 s steps, at most $maxMin minutes) for a quiet moment; $say gets a line every minute. Returns 'quiet' | 'memory' | 'timeout'
function WaitQuiet($root, [int]$maxMin, [scriptblock]$say) {
    $end = (Get-Date).AddMinutes($maxMin); $lastSay = [datetime]::MinValue
    while ($true) {
        $b = QuietBusy $root
        if (-not $b.Count) { return 'quiet' }
        $free = QuietFreeMB
        if ($free -lt $QuietMinFreeMB) { if ($say) { & $say "the PC has only $free MB free memory - going on although: $(($b | Select-Object -First 3) -join ' | ')" }; return 'memory' }
        if ((Get-Date) -ge $end) { if ($say) { & $say "still busy after $maxMin min: $(($b | Select-Object -First 3) -join ' | ')" }; return 'timeout' }
        if ($say -and ((Get-Date) - $lastSay).TotalSeconds -ge 60) { & $say "waiting for a quiet moment (nobody fighting / in a raid / in a dungeon walk): $(($b | Select-Object -First 3) -join ' | ')"; $lastSay = Get-Date }
        Start-Sleep 5
    }
}
