// test_samepw.js - requirement engine.md R3 (owner 2026-10-31: "ADD Them and create the characters I don't want to do this manually", the 20
// academy accounts mylogin82-20): Accounts -> Several at once has ONE password field; a line without ';' is a login or a range ("mylogin82-20") and gets
// that password in the browser (Dashboard/addaccount.js bulkExpand). The password is never stored by the page: the field is emptied after Add.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Dashboard', 'addaccount.js'), 'utf8');
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const i = SRC.indexOf('function bulkExpand(text, pw) {'), j = SRC.indexOf('\n  }\n', i);
check(i > 0 && j > i, 'bulkExpand exists');
const bulkExpand = new Function(SRC.slice(i, j + 4) + '\nreturn bulkExpand;')();
const PW = 'x;Y!!1';
// PKGNAMES-2026-12-11: made-up logins (acct...), never real ones: the package build renames real logins (mylogin82 -> mylogin82), which turned
// "mylogin82-20" into the range "mylogin82-20" (82..20 = not a range) and failed the package run
const r = bulkExpand('acct1-20', PW).split('\n');
check(r.length === 20 && r[0] === 'acct1;' + PW && r[19] === 'acct20;' + PW, 'acct1-20 -> 20 lines acct1;pw ... acct20;pw');
check(bulkExpand('acct1-acct3', PW).split('\n').join('|') === `acct1;${PW}|acct2;${PW}|acct3;${PW}`, 'acct1-acct3 works too');
check(bulkExpand('a1 b2,c3', PW).split('\n').length === 3, 'several logins on one line (space / comma)');
check(bulkExpand('acct5;own;Charname', PW) === 'acct5;own;Charname', 'a full line keeps its own password');
check(bulkExpand('# note\nacct1', PW) === `# note\nacct1;${PW}`, '# lines stay');
check(bulkExpand('acct1-20', '') === 'acct1-20', 'no shared password = text unchanged (the server then says the line needs a password)');
check(bulkExpand('acct1-500', PW).split('\n').length === 1, 'a range above 200 is not expanded');
check(/id="aaBPw"[^>]*type="password"|type="password" id="aaBPw"/.test(SRC), 'the field is a password field');
check(/if \(id\('aaBPw'\)\) id\('aaBPw'\)\.value = ''/.test(SRC), 'the field is emptied after Add');
check(!/localStorage[^\n]*aaBPw|aaBPw[^\n]*localStorage/.test(SRC), 'the password is never kept in browser storage');
console.log(`samepw: ${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
