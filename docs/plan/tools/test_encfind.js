// test_encfind.js - engine.md R11 ENCFIND (tester Vykaax 2026-12-03, L2Swarm 3.14.0 + SwarmHive 1.14.8: "can't create a character or add account
// with an existing character" - new_account.ps1 "You cannot call a method on a null-valued expression"). Source checks (no L2Swarm needed).
const fs = require('fs'), path = require('path');
const S = fs.readFileSync(path.join(__dirname, 'new_account.ps1'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
t('ENCFIND: no bare $opt.GetMethod(...).Invoke on a possibly null class any more', !/\$opt\.GetMethod\('EncryptPassword', \$bf\)\.Invoke/.test(S));
t('ENCFIND: L2Swarm.Services.Option.EncryptPassword(string) first', /\$opt = \$types \| Where-Object \{ \$_\.FullName -eq 'L2Swarm\.Services\.Option' \}[^\n]*\nif \(\$opt\) \{ \$encM = \$opt\.GetMethod\('EncryptPassword', \$bf, \$null, \[Type\[\]\]@\(\[string\]\), \$null\) \}/.test(S));
t('ENCFIND: then any class with a static EncryptPassword(string) -> string', /foreach \(\$t in \$types\) \{\s*try \{ \$m = \$t\.GetMethod\('EncryptPassword'[^\n]*\n\s*if \(\$m -and \$m\.ReturnType -eq \[string\]\) \{ \$encM = \$m; break \}/.test(S));
t('ENCFIND: then any static Encrypt*Pass*(string) -> string', /\$_\.Name -match '\^Encrypt\.\*Pass' -and \$_\.ReturnType -eq \[string\]/.test(S));
t('ENCFIND: nothing found = a clear error naming the L2Swarm version and the way round', /if \(-not \$encM\) \{\s*\$ver = [^\n]*FileVersion[^\n]*\n\s*throw "L2Swarm \$ver has no password encryption method/.test(S));
t('ENCFIND: an empty encryption result is refused (never an account with an empty password)', /if \(-not \$encrypted\) \{ throw /.test(S));
t('ENCFIND: a template without Name / Password / SelectedCharacter names the field instead of the null error', /\$miss = @\('Name', 'Password', 'SelectedCharacter' \| Where-Object \{ -not \$o\.SelectSingleNode\(\$_\) \}\)/.test(S) && S.indexOf('$miss.Count') < S.indexOf("$o.SelectSingleNode('Name').InnerText"));
console.log(`encfind: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
