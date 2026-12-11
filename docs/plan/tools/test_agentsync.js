// AGENTSYNC-2026-12-10 guard (trade.md R4, WORKPLAN P3.2; Vykaax 2026-12-07 17:49: "Runner not using silent (hidden) trade").
// Root cause: every brain character runs its OWN full agent copy Scripts/agent2_<Name>.js; deploys / updates copied only Scripts/agent2.js, so
// the copies never got the 2026-11-22 TransferItems entry (Logs/trade: "TransferItems refused (not callable here: TransferItems)").
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (m, c) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

const AG = rd('Scripts_dev/agent2.js');
const fnBlock = AG.slice(AG.indexOf('const FN = {'), AG.indexOf('\n};', AG.indexOf('const FN = {')));
t('the agent exposes TransferItems to the brain (XFERBRAIN)', /TransferItems: \(target, items\) => TransferItems\(target, items\)/.test(fnBlock));
t('the brain host forwards TransferItems to the agent', /TransferItems: \(target, items\) => promiseCall\('TransferItems'/.test(rd('Dashboard/brain_host/host.js')));

const DS = rd('docs/plan/tools/deploy_swarm.ps1');
const iCopy = DS.indexOf('Copy-Item $devA "$root\\Scripts\\agent2.js" -Force'), iSync = DS.indexOf('attach_agent.js" --sync --apply --force');
t('deploy_swarm: after copying agent2.js it syncs every per-character copy', iCopy > 0 && iSync > iCopy);
// the owner-PC branch (the normal live deploy, 2026-12-10 17:16: the sync ran only in the package branch, 20 copies stayed old)
{ const iLast = DS.lastIndexOf('Log ("DEPLOYED (force={0}) L2Swarm MB={1}"'), iSyncOwn = DS.lastIndexOf('attach_agent.js" --sync --apply --force', iLast);
  t('deploy_swarm: the owner-PC deploy (live reload branch) syncs the copies before its DEPLOYED line', iLast > 0 && iSyncOwn > DS.indexOf('$reloadMB = '));
  const iRs = DS.indexOf('DEPLOYED (force={0}, restart)'), iSyncRs = DS.lastIndexOf('attach_agent.js" --sync --apply --force', iRs);
  t('deploy_swarm: the restart deploy branch syncs the copies too', iRs > 0 && iSyncRs > DS.indexOf("Log \"restart deploy: L2Swarm uses"));
}

// inside the tester package (publish.ps1 runs every test there) release/src/update.ps1 is shipped as <root>/update.ps1 (same bytes)
const IN_PKG = !fs.existsSync(path.join(ROOT, 'release', 'src', 'update.ps1')) && fs.existsSync(path.join(ROOT, 'MANIFEST.sha256')) && fs.existsSync(path.join(ROOT, 'update.ps1'));
const UP = rd(IN_PKG ? 'update.ps1' : 'release/src/update.ps1');
t('update.ps1: SyncAgentCopies defined (attach_agent.js --sync --apply)', /function SyncAgentCopies \{[\s\S]{0,400}attach_agent\.js[\s\S]{0,400}--sync --apply/.test(UP));
const iDef = UP.indexOf('function SyncAgentCopies'), uses = [...UP.matchAll(/SyncAgentCopies(?! \{)/g)].map(m => m.index).filter(i => i !== iDef);
t('update.ps1: called after both agent2.js copies (up-to-date reload + the normal update)', uses.length >= 2 && uses.every(i => i > iDef));
const iLast = UP.lastIndexOf('if (-not $NoDeploy) { SyncAgentCopies }'), iStart = UP.lastIndexOf('StartEverything');
t('update.ps1: the normal update syncs BEFORE L2Swarm starts again (no reload in a fight)', iLast > 0 && iLast < iStart);

const AA = rd('docs/plan/tools/attach_agent.js');
t('attach_agent --sync needs no MCP (runs before the pool / L2Swarm is up)', /if \(a\.includes\('--sync'\)\) \{ sync\(\); return; \}/.test(AA) && AA.indexOf("a.includes('--sync')") < AA.indexOf('poolRunning()', AA.indexOf("a.includes('--sync')")));
t('the tester package ships attach_agent.js', IN_PKG
  ? fs.existsSync(path.join(ROOT, 'docs', 'plan', 'tools', 'attach_agent.js')) && /\sdocs[\\/]plan[\\/]tools[\\/]attach_agent\.js\s*$/m.test(rd('MANIFEST.sha256'))
  : fs.existsSync(path.join(ROOT, 'release', 'package', 'docs', 'plan', 'tools', 'attach_agent.js')));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
