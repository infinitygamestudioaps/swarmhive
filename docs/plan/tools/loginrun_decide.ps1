# LOGINRUN-2026-12-16 (engine.md R15): pure decisions for the login run of l2swarm_ctl.ps1. No I/O here; test: test_loginrun.js
# 2026-12-16 15:56: L2Swarm relaunched itself 3 s after the start (pid 12092 -> 8936); the run logged "pid 12092 is gone - this login run stops"
# and none of the 89 characters was logged in for 2 hours. A new L2Swarm is FOLLOWED, a real crash (none for ~30 s) still stops the run.

# What the running login run does when it checks its L2Swarm.
#   $myPid       pid the run started with (0 = not remembered: any L2Swarm is "mine")
#   $alivePids   pids of the L2Swarm processes running now
#   $mcpUp       the MCP port of the running L2Swarm answers
#   $goneSec     seconds since the run first saw its pid gone (0 while it is there)
#   $graceSec    no L2Swarm at all for this long = a real crash (default 30)
#   $mcpWaitSec  a new L2Swarm whose MCP port does not come up within this long = stop (default 120)
# Returns: 'continue' (same process) | 'follow' (a new process with MCP up: adopt its pid) | 'wait' (check again in ~2 s) | 'stop'
function LoginRunDecide($myPid, $alivePids, $mcpUp, $goneSec, $graceSec = 30, $mcpWaitSec = 120) {
    $alive = @($alivePids | Where-Object { $_ })
    if ($alive.Count -eq 0) { if ($goneSec -ge $graceSec) { return 'stop' } else { return 'wait' } }
    if ((-not $myPid) -or ($alive -contains $myPid)) { return 'continue' }
    if ($mcpUp) { return 'follow' }
    if ($goneSec -ge $mcpWaitSec) { return 'stop' }
    return 'wait'
}

# LOGINFAST-2026-12-16 (engine.md R18, owner "Don't wait + 5 s gap"): when may the next open_account be SENT?
# The gap counts from the last SEND, never from the reply (2026-12-16 18:17-18:33: 89 logins took 941 s, 468 s of it slow replies).
#   $nowSec / $lastSendSec  seconds on one clock ($lastSendSec = $null before the first send)
#   $gapSec                 seconds between two sends (>= 5, the floor stays)
#   $outstanding            requests sent and not answered yet
#   $maxOut                 at most this many unanswered requests at once (default 4)
# Returns: 'send' | 'wait-gap' (not 5 s since the last send) | 'wait-reply' (4 still outstanding: wait for one to finish)
function LoginFastDecide($nowSec, $lastSendSec, $gapSec, $outstanding, $maxOut = 4) {
    if ($outstanding -ge $maxOut) { return 'wait-reply' }
    if (($null -ne $lastSendSec) -and (($nowSec - $lastSendSec) -lt $gapSec)) { return 'wait-gap' }
    return 'send'
}

# What a start does when L2Swarm is already running.
#   $running       an L2Swarm of this install runs
#   $mcpUp         its MCP port answers
#   $openCount     accounts with a config open in it
#   $configCount   switched-on accounts to log in (swarm.config.json autoStart on, not in Settings\start_hold.txt)
# Returns: 'launch' (nothing runs: start it) | 'login-run' (running, no accounts open, accounts wanted: run the login run on it)
#          | 'wait-mcp' (running but MCP not up yet) | 'skip' (already has accounts, or nothing to log in)
function LoginRunStartDecide($running, $mcpUp, $openCount, $configCount) {
    if (-not $running) { return 'launch' }
    if (-not $mcpUp) { return 'wait-mcp' }
    if (($openCount -eq 0) -and ($configCount -gt 0)) { return 'login-run' }
    return 'skip'
}
