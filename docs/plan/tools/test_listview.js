// LISTVIEW-2026-11-27 (owner: "i clicked 'ingame' but it does not work"): Dagger1 + Char1 logged "account not found in the L2Swarm list"
// every 6 min after the 08:11 L2Swarm start - the UI dump showed the Accounts panel in its CARD view (btnToggleViewMode "Switch to list view")
// with no account row for UI Automation. The hook now switches the panel to its list view once and looks again, before scrolling / giving up.
const fs = require('fs'), path = require('path');
const PS = fs.readFileSync(path.join(__dirname, 'client_mode.ps1'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const fn = PS.slice(PS.indexOf('function HookCharacter($name) {'), PS.indexOf('# the selected account\'s panel loads now'));
const iView = fn.indexOf("AutomationIdProperty, 'btnToggleViewMode'"), iScroll = fn.indexOf('the list is VIRTUALIZED'), iNotFound = fn.indexOf('account not found in the L2Swarm list');
t('hook: looks for the panel\'s view switch (btnToggleViewMode)', iView > 0);
t('hook: switches only when it offers the list view (card view on), by Invoke, and says so', /\$vm\.Current\.Name -match 'list view'/.test(fn) && fn.includes('InvokePattern]::Pattern).Invoke()') && fn.includes('switched it to the list view'));
t('hook: looks for the row again after the switch', fn.slice(iView, iScroll).includes("$_.Current.Name -match [regex]::Escape($name)"));
t('order: list view first, then the scroll search, then "not found"', iView > 0 && iScroll > iView && iNotFound > iScroll);
t('safety unchanged: the row must report IsSelected before Hook is pressed', PS.includes('could not select $name in the account list - not pressing Hook'));
// MCPHOOK-2026-11-27: 3.12.7's account panel has no btnHook -> the same hook through MCP manage_hook (the -NoUi path), never a loop
t('no Hook button after the selection = MCP manage_hook (says so)', PS.includes("L2Swarm shows no Hook button (3.12.7 layout) - hooking through MCP manage_hook instead\"; $script:McpHook = $true; return (HookCharacter $name)"));
t('the MCP path runs for -NoUi or that flag, and calls manage_hook start for the account config', PS.includes('if ($NoUi -or $script:McpHook) {') && PS.includes("Mcp 'manage_hook' @{ action = 'start'; account_name = $cfg }"));
t('the MCP path comes before the UI search (the 2nd call cannot loop)', PS.indexOf('if ($NoUi -or $script:McpHook) {') < PS.indexOf("AutomationIdProperty, 'btnToggleViewMode'"));
console.log(`listview: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
