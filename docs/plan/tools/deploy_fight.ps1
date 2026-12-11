# DEPLOYFIGHT-2026-11-25 (owner: "Ja, ret deploy-scriptet"; live: the 15:16:32 deploy restarted Spoiler11's script in a fight at 65 % HP - his log was
# empty for the reload and he died 17 s later at Devil's Isle): a deploy reloads EVERY script, so it waited while any character fought below 70 % HP.
# QUIETDEPLOY-2026-12-10 (safety.md S6): replaced by quiet_gate.ps1 QuietWhy - ANY fight (any HP), an escape, a raid / mission, a dungeon walk.
# DeployFightWhy stays as the name deploy_swarm.ps1 (and older copies of it) call. Dot-sourced by deploy_swarm.ps1.
. "$PSScriptRoot\quiet_gate.ps1"
$DeployFightBelow = 101   # (kept for old readers: every HP counts now)
function DeployFightWhy($s) { return (QuietWhy $s) }
