/* Tests for the core engine and the HQ Excel export. No packages: run with  node tests/run-tests.js
   Optional: pass a folder to also write the sample workbook there (to open it in Excel). */
'use strict';
var path = require('path');
var fs = require('fs');
var M = require(path.join(__dirname, '..', 'src', 'core.js'));
var X = require(path.join(__dirname, '..', 'src', 'xlsx.js'));
var F = require(path.join(__dirname, '..', 'src', 'failsafe.js'));
var FM = require(path.join(__dirname, '..', 'src', 'forms.js'));

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) pass++;
  else { fail++; console.log('FAIL: ' + name); }
}
function eq(a, b, name) { ok(a === b, name + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function byLabel(s, label) {
  var m = /^Executive (\d\d)$/.exec(label);                       /* "Executive 07" = the 7th sheet of the sample data */
  if (m && s.forms['F' + m[1]]) return s.forms['F' + m[1]];
  return s.formOrder.map(function (id) { return s.forms[id]; }).filter(function (f) { return f.label === label; })[0];
}
function firstInd(s, f) { return f.items.filter(function (it) { return s.goals[it.goalId].level === 'individual'; })[0]; }

/* --- numbers --- */
eq(M.parseNum('20%'), 20, 'parse 20%');
eq(M.parseNum(' 20 % '), 20, 'parse with spaces');
eq(M.parseNum('1,200'), 1200, 'parse 1,200');
eq(M.parseNum('1,234,567.5'), 1234567.5, 'parse thousands and decimals');
eq(M.parseNum(''), null, 'parse empty');
eq(M.parseNum('abc'), undefined, 'parse text');
eq(M.parseNum('1,5'), undefined, 'a decimal comma is refused, not read as 15');
eq(M.parseNum('12,34,5'), undefined, 'odd comma groups are refused');
eq(M.parseNum('1e5'), undefined, 'exponents are refused');
eq(M.parseNum('5.'), undefined, 'a trailing dot is refused');
eq(M.parseNum(new Array(400).join('1')), undefined, 'a number too long to hold is refused');
eq(M.parseNum('1000000000000000'), undefined, 'a number above the limit is refused');
eq(M.fmt(1234.5), '1,234.5', 'format thousands');
eq(M.fmt(Infinity), '', 'never print Infinity');
eq(M.fmtDate(new Date(2026, 10, 25, 15, 49).toISOString()), 'Nov 25, 2026', 'dates read month, day, year');
eq(M.fmtShort(new Date(2026, 10, 5).toISOString()), 'Nov 5', 'short dates read month, day');
eq(M.fmtDateTime(new Date(2026, 10, 25, 15, 49).toISOString()), 'Nov 25, 2026, 3:49 PM', 'date and time');
eq(M.fmtTime(new Date(2026, 10, 25, 0, 5).toISOString()), '12:05 AM', 'just after midnight');
eq(M.fmtTime(new Date(2026, 10, 25, 12, 0).toISOString()), '12:00 PM', 'noon');
eq(M.fmtTime(new Date(2026, 10, 25, 9, 7).toISOString()), '9:07 AM', 'morning');
eq(M.fmtTime(new Date(2026, 10, 25, 23, 59).toISOString()), '11:59 PM', 'late evening');

/* --- sample data --- */
eq(M.goalCode({ no: 3 }), 'MBO 03', 'an objective is called an MBO');
var s = M.create();
ok(M.valid(s), 'sample data passes the saved-data check');
eq(s.formOrder.length, 16, 'number of MBO sheets');
eq(s.goalOrder.length, 44, 'number of goals');
ok(M.REGIONS.every(function (r) { return r.region === 'North America'; }), 'scope is North America only');
eq(s.forms[s.formOrder[0]].position, 'President, Doosan Bobcat North America', 'it starts with the President of NA');
eq(s.forms.F01.label, 'Edward Song', 'with the real name');
eq(s.forms.F16.label, 'Amy Wilson', 'and ends with the 16th executive');
eq(s.goals.G01.theme, 'CEO Strategic Objective A', 'cascaded goals sit under a CEO Strategic Objective');
ok(s.goals.G01.initiative !== '' && s.goals.G05.initiative === '', 'a CEO Strategic Objective may or may not be broken down into initiatives');
eq(M.ADMINS.join(), 'Aaron,Lexi,Gust', 'the three admins');
eq(s.user, 'Aaron', 'Aaron is the first admin');
var r = M.readiness(s);
eq(r.off.length, 1, 'exactly one MBO is off 100%');
eq(r.off[0].form.id, 'F12', 'the off MBO sheet');
eq(r.off[0].total, 95, 'the off MBO total');
eq(r.flags, 4, 'flagged weights');
eq(r.flagged.length, 4, 'flagged weights are listed');
eq(r.agreed, 8, 'eight MBOs agreed in the sample data');
eq(r.people, 16, '16 people for 16 sheets');
eq(s.versions.length, 2, 'seed versions');
ok(s.log.length > 10, 'seed log has entries');
ok(JSON.stringify(s).indexOf('Executive 0') < 0, 'no generic executive names');
ok(/[Ll]orem|[Ii]psum/.test(JSON.stringify(s.goals)), 'the MBO text is placeholder text');
eq(s.goals.G02.target, 220, 'seed target change');
eq(s.goals.G02.cap, 264, 'seed cap, typed');
eq(s.goals.G02.threshold, 198, 'seed threshold, typed');

/* --- saved data that is not usable is refused --- */
ok(!M.valid(null), 'no data');
ok(!M.valid({ goals: {}, forms: {}, log: [] }), 'older shape without a schema number');
var broken = M.create(); delete broken.versions;
ok(!M.valid(broken), 'data without versions');
broken = M.create(); delete broken.goals.G01.scores;
ok(!M.valid(broken), 'a goal without scores');
function bad(change, name) { var z = M.create(); change(z); ok(!M.valid(z), name); }
bad(function (z) { z.goals['G01"><x'] = z.goals.G01; z.goalOrder[0] = 'G01"><x'; delete z.goals.G01; }, 'an MBO id that is not a plain id');
bad(function (z) { z.goals.G01.id = 'G02'; }, 'an MBO whose id does not match its place');
bad(function (z) { z.goals.G01.target = '100'; }, 'a number stored as text');
bad(function (z) { z.goals.G01.target = '12,5'; }, 'a mistyped number stored as text');
bad(function (z) { z.goals.G01.myhr = 'high'; }, 'a score in words');
bad(function (z) { z.goals.G01.target = new Array(260).join('x'); }, 'a description that is too long');
var okWords = M.create(); okWords.goals.G01.target = '3 sites doing X'; okWords.goals.G01.cap = '3 sites doing X plus Y';
ok(M.valid(okWords), 'a result described in words is valid data');
bad(function (z) { z.forms.F01.items[0].final.impact = 'x'; }, 'a score stored as text');
bad(function (z) { delete z.forms.F02.items[0].review; }, 'an MBO line with no private review');
bad(function (z) { z.forms.F01.items[0].self.impact = 'x'; }, 'a self-evaluation stored as text');
bad(function (z) { delete z.forms.F01.items[0].self; }, 'an MBO line with no self-evaluation');
bad(function (z) { z.forms.F02.items[0].weight = '15'; }, 'a weight stored as text');
bad(function (z) { z.forms.F02.label = 7; }, 'a sheet label that is not text');
bad(function (z) { z.forms.F99 = z.forms.F02; }, 'a sheet that is not in the list');
bad(function (z) { z.log[0].who = null; }, 'a change log entry without a name');
bad(function (z) { z.versions[0].data.goalOrder = null; }, 'a version with a broken list');
broken = M.create(); broken.forms.F02.region = 'EMEA';
ok(!M.valid(broken), 'an MBO in a region that no longer exists');

/* --- one goal, many MBOs --- */
var c = M.carriers(s, 'G01');
eq(c.length, 16, 'G01 is on every MBO sheet');
var n0 = s.log.length;
var res = M.setGoalField(s, 'G01', 'target', 150);
eq(res.forms, 16, 'change reports the sheets reached');
eq(res.withdrawn, 8, 'a target change takes back the eight agreements');
eq(M.readiness(s).agreed, 0, 'no MBO is agreed after its target changed');
eq(s.log.length, n0 + 2, 'the target and the agreements are logged');
/* threshold, target and cap are three typed numbers: no rule makes one from another (decision 105) */
eq(s.goals.G01.cap, 120, 'a new target leaves the cap as it was');
eq(s.goals.G01.threshold, 90, 'and the threshold');
eq(M.setGoalField(s, 'G01', 'target', 150), null, 'no change, no log');
ok(M.outOfOrder(s.goals.G01), 'a target above the cap is out of order');
M.setGoalField(s, 'G01', 'cap', 200);
M.setGoalField(s, 'G01', 'threshold', 100);
ok(!M.outOfOrder(s.goals.G01), 'threshold 100, target 150, cap 200 go up: in order');
M.setGoalField(s, 'G01', 'target', 160);
eq(s.goals.G01.cap + '/' + s.goals.G01.threshold, '200/100', 'typed numbers are kept');
M.setGoalField(s, 'G04', 'target', null);
eq(s.goals.G04.cap + '/' + s.goals.G04.threshold, '480/360', 'clearing the target leaves threshold and cap');
ok(!M.outOfOrder(s.goals.G04), 'with a number missing, nothing is called out of order');
M.setGoalField(s, 'G04', 'target', 400);
/* less is better (a scrap rate): the three numbers go down, and that is in order too */
var sd = M.create();
M.setGoalField(sd, 'G20', 'threshold', 3.5); M.setGoalField(sd, 'G20', 'target', 3); M.setGoalField(sd, 'G20', 'cap', 2.5);
ok(!M.outOfOrder(sd.goals.G20), 'threshold 3.5, target 3, cap 2.5 go down: in order');
M.setGoalField(sd, 'G20', 'cap', 4);
ok(M.outOfOrder(sd.goals.G20), 'threshold 3.5, target 3, cap 4 go in no direction: out of order');
ok(sd.goals.G20.lowerBetter === undefined && sd.goals.G20.capAuto === undefined && M.followFactors === undefined, 'there is no direction switch and no rule that fills numbers in');

/* --- weights --- */
var f12 = byLabel(s, 'Executive 12');
M.setWeight(s, f12.id, firstInd(s, f12).goalId, 15);
eq(M.formTotal(s, f12.id), 100, 'weight fix brings the MBO to 100%');
eq(M.readiness(s).off.length, 0, 'all MBOs at 100%');
var f02 = byLabel(s, 'Executive 02');
var w = M.setWeight(s, f02.id, 'G01', 20);
ok(w.flagged, 'weight different from the standard weight is flagged');
eq(w.total, 105, 'total after override');
w = M.setWeight(s, f02.id, 'G01', 15);
ok(!w.flagged, 'back to the standard weight clears the flag');
eq(M.findItem(f02, 'G01').weight, null, 'the standard weight is stored as "follow"');
ok(M.setWeight(s, f02.id, 'G01', -10).error, 'a negative weight is refused');
ok(M.setWeight(s, f02.id, 'G01', 101).error, 'a weight above 100 is refused');
eq(M.weightOf(s, f02, M.findItem(f02, 'G01')), 15, 'a refused weight changes nothing');
ok(M.setRegionWeight(s, 'G06', 'NA', 250).error, 'a standard weight above 100 is refused');

/* --- totals are exact --- */
var s3 = M.create(), f3 = byLabel(s3, 'Executive 02');
f3.items.forEach(function (it) { M.setWeight(s3, f3.id, it.goalId, 0); });
M.setWeight(s3, f3.id, f3.items[0].goalId, 33.33); M.setWeight(s3, f3.id, f3.items[1].goalId, 33.33); M.setWeight(s3, f3.id, f3.items[2].goalId, 33.34);
eq(M.formTotal(s3, f3.id), 100, '33.33 + 33.33 + 33.34 is exactly 100');

/* --- standard weight flows to MBOs that follow it --- */
var before = M.formTotal(s, f02.id);
var rw = M.setRegionWeight(s, 'G06', 'NA', 10);
eq(M.formTotal(s, f02.id), before + 5, 'a standard weight change reaches the MBO');
ok(rw.forms >= 7, 'followers counted');
M.setRegionWeight(s, 'G06', 'NA', 5);
eq(M.formTotal(s, f02.id), 100, 'and back');

/* --- agreed with the executive --- */
ok(M.setAgreed(s, f02.id, true), 'mark as agreed');
ok(!!f02.agreed && f02.agreed.who === 'Aaron', 'who agreed is kept');
M.setWeight(s, f02.id, 'G01', 20);
eq(f02.agreed, null, 'changing a weight takes the agreement back');
ok(M.setAgreed(s, f02.id, true).error, 'an MBO off 100% is not marked as agreed');
M.setWeight(s, f02.id, 'G01', 15);

/* --- add, remove, delete --- */
var added = M.addGoal(s, { title: 'Test goal' });
M.addGoalToForm(s, f02.id, added.goal.id);
eq(M.findItem(f02, added.goal.id).weight, 0, 'new individual goal starts at 0%');
eq(M.deleteGoal(s, added.goal.id), null, 'a goal on an MBO is not deleted');
M.removeGoalFromForm(s, f02.id, added.goal.id);
eq(M.findItem(f02, added.goal.id), null, 'goal removed');
ok(M.deleteGoal(s, added.goal.id), 'a goal on no MBO is deleted');
eq(s.goals[added.goal.id], undefined, 'and gone from the master list');

/* --- create and delete an MBO --- */
var s5 = M.create(), n5 = s5.formOrder.length;
ok(M.addForm(s5, { name: '   ' }).error, 'an MBO needs a name');
ok(M.addForm(s5, { name: new Array(70).join('x') }).error, 'an over-long name is refused');
var nf = M.addForm(s5, { name: '  Executive   22 ', position: ' Position V ' });
eq(nf.form.label, 'Executive 22', 'the name is tidied');
eq(nf.form.position, 'Position V', 'the position is tidied');
eq(s5.formOrder.length, n5 + 1, 'the MBO is added');
eq(nf.form.items.length, 0, 'with no MBOs: nothing is given unless it is chosen');
eq(nf.total, 0, 'so the total is 0%');
/* not every cascaded MBO goes to every executive (decision 107) */
var nfc = M.addForm(s5, { name: 'Executive 23', position: 'P', goals: ['G01', 'G03', 'G07', 'G99'] });
eq(nfc.form.items.map(function (it) { return it.goalId; }).join(), 'G01,G03', 'a new executive gets the cascaded MBOs that were chosen, and nothing else');
eq(nfc.total, 25, 'at their standard weights');
M.deleteForm(s5, nfc.form.id);
ok(!nf.form.second, 'a first MBO is not a second MBO');
ok(M.valid(s5), 'data with a new MBO is still valid');
eq(M.readiness(s5).people, 17, 'one more person');
var nf2 = M.addForm(s5, { name: 'tracy schmitz', position: '' });
eq(nf2.form.label, 'Tracy Schmitz (set 2)', 'a further sheet for the same executive is numbered');
eq(nf2.form.name, 'Tracy Schmitz', 'and keeps the spelling of the name already there');
ok(nf2.form.second, 'and is marked as an additional MBO');
eq(nf2.form.position, byLabel(s5, 'Executive 05').position, 'and takes the position already known when none is typed');
ok(nf2.form.id !== nf.form.id && !!s5.forms[nf2.form.id], 'ids are unique');
eq(M.readiness(s5).people, 17, 'no new person for a second sheet');
ok(M.deleteForm(s5, 'F01').error, 'the President MBO is not deleted');
eq(M.deleteForm(s5, 'nope'), null, 'deleting an unknown MBO does nothing');
var goals5 = s5.goalOrder.length, f5 = byLabel(s5, 'Executive 08'), ind5 = firstInd(s5, f5).goalId;
var snap5 = M.snapshot(s5);
var del = M.deleteForm(s5, f5.id);
eq(del.lines, 10, 'delete reports the goal lines removed');
eq(s5.forms[f5.id], undefined, 'the MBO is gone');
eq(s5.formOrder.indexOf(f5.id), -1, 'and out of the order');
eq(s5.goalOrder.length, goals5, 'its goals stay in the master list');
eq(M.carriers(s5, ind5).length, 0, 'an individual goal of a deleted MBO is carried by none');
eq(M.carriers(s5, 'G01').length, n5 - 1, 'a cascaded MBO is with one executive less (the two new sets were given none)');
ok(M.valid(s5), 'data after a delete is still valid');
eq(M.diff(snap5, M.snapshot(s5)).filter(function (x) { return x.field === 'Executive deleted'; }).length, 1, 'compare shows the MBO as removed');
M.undoTo(s5, snap5, 'test');
ok(!!s5.forms[f5.id] && s5.forms[f5.id].items.length === 10, 'undo brings the MBO back whole');
eq(s5.formOrder.indexOf(f5.id), snap5.formOrder.indexOf(f5.id), 'in its old place');
var bookNew = X.build(s5);
eq(bookNew.tabs.length, s5.formOrder.length + 1, 'the export has a tab for the new MBOs');
ok(bookNew.tabs.indexOf('Tracy Schmitz (set 2)') >= 0, 'named after the new sheet');
M.setPhase(M.create(), 'locked');
var s6 = M.create(); var f6 = byLabel(s6, 'Executive 12'); M.setWeight(s6, f6.id, firstInd(s6, f6).goalId, 15); M.setPhase(s6, 'locked');
eq(M.addForm(s6, { name: 'Executive 30' }), null, 'no new MBO once the year is locked');
eq(M.deleteForm(s6, f6.id), null, 'no delete once the year is locked');

/* --- change the name of an executive and a position --- */
var s7 = M.create(), f7 = byLabel(s7, 'Executive 05'), f7b = M.addForm(s7, { name: 'Tracy Schmitz', position: 'Second role' }).form;
eq(M.setFormDetails(s7, f7.id, { name: 'Tracy Schmitz', position: f7.position }), null, 'no change, no log');
ok(M.setFormDetails(s7, f7.id, { name: '', position: 'x' }).error, 'a name is needed');
ok(M.setFormDetails(s7, f7.id, { name: 'trampas goodmanson', position: 'x' }).error, 'the name of another executive is refused');
eq(f7.name, 'Tracy Schmitz', 'a refused change changes nothing');
var rn = M.setFormDetails(s7, f7.id, { name: ' Executive  55 ', position: 'Position Z' });
eq(rn.entries.length, 2, 'name and position are both logged');
eq(f7.label, 'Executive 55', 'the MBO is relabelled');
eq(f7b.label, 'Executive 55 (set 2)', 'and so is the other MBO of the same executive');
eq(f7b.name, 'Executive 55', 'which keeps the same person');
eq(f7.position, 'Position Z', 'the position changes on this MBO');
ok(f7b.position !== 'Position Z', 'and only on this MBO');
eq(M.readiness(s7).people, 16, 'still 16 people');
ok(M.valid(s7), 'data after a rename is still valid');
ok(M.setFormDetails(s7, 'F01', { name: 'Edward Song', position: 'President NA' }), 'the President sheet can be edited too');

/* --- goals pasted from Excel --- */
var pg = M.parseGoalRows('Objective\tStrategic initiative\tKPI\tTarget\r\nGoal A\tInit A\tKPI A\t1,200\n\n  Goal B  \n\tInit C\tKPI C\t5\nGoal D\t\t\t12,5\nGoal E\tI\tK\t12.5%');
eq(pg.rows.length, 5, 'the heading row and empty lines are skipped');
eq(pg.good, 3, 'three rows are usable');
eq(pg.rows[0].target, 1200, 'a target with a thousands comma is read');
eq(pg.rows[1].title, 'Goal B', 'one column is enough, and spaces are trimmed');
eq(pg.rows[1].target, null, 'no target is fine');
eq(pg.rows[2].problem, 'No objective', 'a row without an objective is not usable');
eq(pg.rows[3].problem, 'Target is not a number', 'a row with a bad target is not usable');
eq(M.parseGoalRows('').rows.length, 0, 'an empty paste gives nothing');
eq(M.parseGoalRows(new Array(260).join('X\n')).more, 59, 'at most 200 rows are taken at once');
var s8 = M.create(), g8 = s8.goalOrder.length;
var ag = M.addGoals(s8, pg.rows, 'shared');
eq(ag.goals.length, 3, 'only the usable rows become goals');
eq(s8.goalOrder.length, g8 + 3, 'they are in the master list');
eq(ag.goals[0].target, 1200, 'with the target');
eq(ag.goals[0].cap, null, 'the cap is empty: it is typed afterwards');
eq(ag.goals[0].threshold, null, 'and so is the threshold');
eq(ag.goals[0].level, 'shared', 'at the chosen level');
eq(ag.goals[0].kpi, 'KPI A', 'and the KPI');
ok(M.valid(s8), 'data after a paste is still valid');
eq(M.addGoals(s8, [{ title: '', problem: 'No objective' }], 'individual'), null, 'nothing usable, nothing added');

/* --- in use by another admin: everything can be read, nothing changed --- */
var s9 = M.create(); s9.viewOnly = true;
var f9 = byLabel(s9, 'Executive 02'), j9 = JSON.stringify(M.snapshot(s9));
eq(M.setGoalField(s9, 'G01', 'target', 5), null, 'no target change');
eq(M.setWeight(s9, f9.id, 'G01', 5), null, 'no weight change');
eq(M.setRegionWeight(s9, 'G01', 'NA', 5), null, 'no standard weight change');
eq(M.addGoal(s9, { title: 'x' }), null, 'no new goal');
eq(M.addGoals(s9, [{ title: 'x', problem: '' }], 'individual'), null, 'no paste');
eq(M.addForm(s9, { name: 'x' }), null, 'no new MBO');
eq(M.deleteForm(s9, f9.id), null, 'no delete');
eq(M.setFormDetails(s9, f9.id, { name: 'x', position: '' }), null, 'no rename');
eq(M.setAgreed(s9, f9.id, false), null, 'no change to agreed');
eq(M.removeGoalFromForm(s9, f9.id, 'G01'), null, 'no goal removed');
eq(M.addGoalToForm(s9, f9.id, 'G09'), null, 'no goal added');
eq(JSON.stringify(M.snapshot(s9)), j9, 'the data is untouched');

/* --- the read-only copy --- */
var sf = M.create();
sf.goals.G01.title = 'Odd <b>&</b> "text"'; sf.forms.F01.items[0].review.impact = 888.75; sf.forms.F02.items[0].review.impact = 888.75;
var ro = F.build(sf, { doosan: 'data:image/png;base64,AAAA', bobcat: 'data:image/png;base64,BBBB' });
ok(ro.html.indexOf('<script') < 0 && ro.html.indexOf('onclick') < 0 && ro.html.indexOf('javascript:') < 0, 'the read-only copy contains no program');
ok(ro.html.indexOf('<input') < 0 && ro.html.indexOf('<button') < 0 && ro.html.indexOf('<textarea') < 0, 'and nothing to type into or press');
ok(sf.formOrder.every(function (id) { return ro.html.indexOf('id="mbo-' + id + '"') > 0 && ro.html.indexOf(sf.forms[id].label) > 0; }), 'it has a section for every MBO');
ok(ro.html.indexOf('Odd &lt;b&gt;&amp;&lt;/b&gt; &quot;text&quot;') > 0 && ro.html.indexOf('Odd <b>') < 0, 'text is escaped');
ok(ro.html.indexOf('888.75') < 0, 'the private review is not in it');
ok(ro.html.indexOf('First draft') > 0 && ro.html.indexOf('id="master"') > 0, 'it lists the master list and the saved versions');
ok(ro.html.indexOf('@page{size:landscape') > 0 && ro.html.indexOf('section.mbo,section#cascade') > 0, 'it prints on landscape paper, one executive on a page');
ok(ro.html.indexOf('Who has each cascaded MBO') > 0 && (ro.html.split('<table class="who">')[1] || '').split('</table>')[0].split('<tr').length === 16 + 3, 'the read-only copy has the table of who has each cascaded MBO: one row for each executive');
ok((ro.html.split('<table class="who">')[1] || '').indexOf('888.75') < 0, 'and nothing private is in it');
ok(ro.html.indexOf('15 of 16 executives') > 0 && ro.html.indexOf('Without it: Jason Mayberry') > 0 && ro.html.indexOf('Without it: Amy Wilson') > 0, 'the read-only copy says who is without a cascaded MBO');
ok(ro.html.indexOf('id="cascade"') > 0 && ro.html.indexOf('Cascaded MBOs in total') > 0 && ro.html.indexOf('CEO Strategic Objective A') > 0, 'it has the cascade map with its total');
ok(ro.html.indexOf('FC10') < 0, 'no forecast columns in Draft');
var sg = M.create(); var fg = byLabel(sg, 'Executive 12'); M.setWeight(sg, fg.id, firstInd(sg, fg).goalId, 15); M.setPhase(sg, 'locked'); M.setPhase(sg, 'scoring');
sg.formOrder.forEach(function (id) { sg.forms[id].items[0].review.impact = 888.75; });
var ro2 = F.build(sg, {});
ok(ro2.html.indexOf('FC10') > 0 && ro2.html.indexOf('President final') > 0, 'forecast and scores appear once the year is being scored');
ok(ro2.html.indexOf('888.75') < 0, 'and still no private review');
if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], 'read-only.html'), ro2.html);

/* --- the data file --- */
var back = JSON.parse(JSON.stringify(M.create()));
ok(M.valid(back), 'a data file written and read back is accepted');
ok(!M.valid(JSON.parse('{"hello":1}')), 'another JSON file is refused');

/* --- a weight set for one executive survives changes of the standard weight (found by a test user, decision 99) --- */
var sw = M.create(), swForm = sw.forms.F03, swItem = M.findItem(swForm, 'G01');
eq(M.weightOf(sw, swForm, swItem), 20, 'the sample has an executive with an adjusted weight of 20% on MBO 01');
M.setRegionWeight(sw, 'G01', 'NA', 20); M.setRegionWeight(sw, 'G01', 'NA', 15);
eq(M.weightOf(sw, swForm, swItem), 20, 'the adjusted weight is still 20% after the standard weight went to 20% and back to 15%');
ok(!!swForm.agreed, 'and the executive is still marked as agreed');
eq(M.setWeight(sw, 'F03', 'G01', null), null, 'an emptied weight cell changes nothing');
var xd = X.build(M.create());
ok(xd.bytes.length > 0 && !M.showsForecast(M.create()), 'in Draft the export is built without forecasts');

/* --- a result is a number or a few words (decision 106) --- */
eq(M.parseValue('1,200'), 1200, 'digits are a number');
eq(M.parseValue(' 12.5% '), 12.5, 'also with a percent sign');
eq(M.parseValue('3 sites doing X'), '3 sites doing X', 'words are kept as words');
eq(M.parseValue('  three   sites  '), 'three sites', 'with the spaces tidied');
eq(M.parseValue(''), null, 'nothing typed is nothing');
eq(M.parseValue('12,5'), undefined, 'a mistyped number is not taken as words');
eq(M.parseValue('1..2'), undefined, 'nor is this one');
eq(M.parseValue('-5'), -5, 'a number below zero is a number');
var sw2 = M.create(), wg = sw2.goals.G20;
ok(M.setGoalField(sw2, 'G20', 'threshold', '1 site doing X'), 'a threshold in words');
ok(M.setGoalField(sw2, 'G20', 'target', '3 sites doing X'), 'a target in words');
ok(M.setGoalField(sw2, 'G20', 'cap', '3 sites doing X plus Y'), 'a cap in words');
eq(wg.target, '3 sites doing X', 'the words are kept as typed');
ok(!M.outOfOrder(wg), 'words are never called out of order');
ok(M.setGoalField(sw2, 'G20', 'target', '250'), 'typing digits again makes it a number');
eq(wg.target, 250, 'the target is the number 250');
ok(!M.outOfOrder(wg), 'a number between two descriptions is not called out of order');
ok(M.setGoalField(sw2, 'G20', 'target', '12,5').error, 'a mistyped number is refused with a sentence');
ok(M.setGoalField(sw2, 'G20', 'target', new Array(260).join('x')).error, 'a description over 200 characters is refused');
eq(wg.target, 250, 'and nothing was changed');
ok(M.valid(sw2), 'the data is valid');
eq(sw2.log.filter(function (e) { return e.field === 'Cap (120)'; }).pop().now, '3 sites doing X plus Y', 'the change log shows the words');
var pw = M.parseGoalRows('Open sites\t\t\t3 sites doing X\nBad one\t\t\t1,5', sw2);
eq(pw.rows[0].target, '3 sites doing X', 'a pasted target in words is taken');
eq(pw.rows[1].problem, 'Target is not a number', 'a pasted mistyped number is not');
eq(M.addGoals(sw2, pw.rows, 'individual').goals[0].target, '3 sites doing X', 'and the MBO is created with it');
var bw = Buffer.from(X.build(sw2).bytes).toString('utf8');
ok(bw.indexOf('3 sites doing X plus Y') > 0, 'the HQ Excel writes the words');
ok(F.build(sw2, {}).html.indexOf('3 sites doing X plus Y') > 0, 'and so does the read-only copy');
var sample = M.create(), wordy = Object.keys(sample.goals).filter(function (id) { return typeof sample.goals[id].target === 'string'; });
eq(wordy.length, 1, 'the sample has one MBO whose results are in words');
ok(M.carriers(sample, wordy[0]).length === 1 && M.carriers(sample, wordy[0])[0].form.id === 'F03', 'on the third executive');

/* --- which executives have an MBO is chosen for each MBO (decision 107) --- */
var sc = M.create();
/* the sample shows it: two executives are each without one cascaded MBO, and still add up to 100% */
eq(M.carriers(sc, 'G05').length, 15, 'in the sample one executive is without MBO 05');
eq(M.carriers(sc, 'G06').length, 15, 'and another is without MBO 06');
ok(!M.findItem(sc.forms.F07, 'G06') && M.formTotal(sc, 'F07') === 100 && !M.findItem(sc.forms.F16, 'G05') && M.formTotal(sc, 'F16') === 100, 'both still add up to 100%');
eq(M.carriers(sc, 'G04').length, 16, 'in the sample a cascaded MBO is with all 16');
var keep = sc.formOrder.filter(function (id) { return id !== 'F04' && id !== 'F09'; });
var rc = M.setCarriers(sc, 'G04', keep);
ok(rc && rc.removed.length === 2 && rc.added.length === 0, 'two executives are taken off a cascaded MBO in one step');
eq(M.carriers(sc, 'G04').length, 14, 'it is now with 14');
ok(!M.findItem(sc.forms.F04, 'G04') && M.formTotal(sc, 'F04') === 90, 'the executive no longer has it, and the total says so');
eq(M.setCarriers(sc, 'G04', keep), null, 'the same list again changes nothing');
var rc2 = M.setCarriers(sc, 'G04', keep.concat(['F04']));
ok(rc2 && rc2.added.length === 1 && M.weightOf(sc, sc.forms.F04, M.findItem(sc.forms.F04, 'G04')) === 10, 'an executive is put back, at the standard weight');
ok(M.setCarriers(sc, 'G20', ['F02', 'F03']).error, 'an individual MBO is for one executive');
ok(M.valid(sc), 'the data is valid');
ok(sc.log.filter(function (e) { return e.field === 'MBO removed' && e.goalId === 'G04'; }).length === 2, 'each removal is in the change log');
var scl = M.create(); M.setWeight(scl, 'F12', scl.forms.F12.items[8].goalId, 15); M.setPhase(scl, 'locked');
eq(M.setCarriers(scl, 'G04', []), null, 'after the lock the executives of an MBO stay as they are');

/* --- the self-review through Microsoft Forms: a form of their own for each executive (decision 121) --- */
var sv = M.create();
sv.forms.F02.items[0].review.impact = 888.75;                 /* a marker: nothing private may reach a file */
var fq = M.formsQuestions(sv, 'F12');
ok(fq.length === 20 && fq[0].kind === 'result' && fq[1].kind === 'comment' && fq[0].no === 1 && fq[19].no === 36, 'the form of an executive has a Result and a Comment question for each of their 10 MBOs');
eq(fq[0].title, 'Result for MBO 01: Elit sed do (KPI: KPI 01. Threshold 90, target 100, cap 120. Weight 15%.)', 'the Result question names the MBO with its KPI, targets and weight');
eq(fq[1].title, 'Comment on MBO 01: Elit sed do', 'the Comment question names the MBO');
ok(M.formsQuestions(sv, 'F07').length === 18 && M.formsQuestions(sv, 'nope').length === 0, 'an executive with 9 MBOs has 18 questions');
eq(M.formsTitle(sv, 'F12'), 'MBO self-review 2027 - Jim Flynn', 'the form is named for the year and the executive');
var doc = FM.questionsDoc(sv, 'F12'), docText = Buffer.from(doc.bytes).toString('latin1');
ok(doc.fileName === 'MBO self-review 2027 - Jim Flynn.docx' && doc.bytes[0] === 0x50 && doc.bytes[1] === 0x4B && docText.indexOf('word/document.xml') > 0, 'the questions are written as a Word file for "Quick import", named for the executive');
ok(fq.every(function (q, i) { return docText.indexOf((i + 1) + '. ' + q.title) > 0; }) && docText.indexOf('MBO self-review 2027 - Jim Flynn') > 0, 'it has the title and every question, numbered');
ok(docText.indexOf('888.75') < 0 && sv.formOrder.every(function (id) { return id === 'F12' || docText.indexOf(sv.forms[id].name) < 0; }) && !/\b(you|your)\b/i.test(docText.replace(/<[^>]+>/g, ' ')), 'no score, no other executive, and its text addresses nobody as "you"');
var zipAll = FM.bundle(sv, new Uint8Array([137, 80, 78, 71])), zipText = Buffer.from(zipAll.bytes).toString('latin1');
ok(zipAll.forms === 16 && /files for Microsoft Forms\.zip$/.test(zipAll.fileName) && zipText.indexOf('Word files/MBO self-review 2027 - Jim Flynn.docx') > 0 && zipText.indexOf('Doosan Bobcat logo.png') > 0 && zipText.indexOf('How to make the forms.txt') > 0, 'one zip file holds the Word file of every executive, the logo and the guide');
ok(/Quick import/.test(FM.guide(sv)) && FM.guide(sv).indexOf(FM.COLOR) > 0 && FM.COLOR === '005EB8' && !/\b(you|your)\b/i.test(FM.guide(sv)) && FM.guide(sv).split('\r\n').length < 14, 'the guide is short, names Quick import and the color, and addresses nobody as "you"');
/* the link of the finished form */
ok(/not a link to a form in Microsoft Forms/.test(M.setFormLink(sv, 'F12', 'https://example.com/r/abc').error) && /not a link/.test(M.setFormLink(sv, 'F12', 'forms.office.com/r/abc').error) && M.setFormLink(sv, 'F12', '') === null, 'a link that is not to Microsoft Forms is refused with a sentence');
var sl = M.setFormLink(sv, 'F12', '  https://forms.office.com/r/AbC123xyz ');
ok(sl && sl.entries[0].field === 'Self-review form connected' && M.formLink(sv, 'F12') === 'https://forms.office.com/r/AbC123xyz' && M.formLink(sv, 'F03') === '' && M.valid(sv), 'the link of the form is kept for the executive, tidied, and is in the change log');
ok(/already the form of Jim Flynn/.test(M.setFormLink(sv, 'F03', 'https://forms.office.com/r/AbC123xyz').error) && M.setFormLink(sv, 'F12', 'https://forms.office.com/r/AbC123xyz') === null, 'one form cannot be the form of two executives, and the same link again changes nothing');
ok(M.setFormLink(sv, 'F03', 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=Q1w2&x=1').entries.length === 1, 'the other addresses of Microsoft Forms are known too');
ok(/for editing, not for answering/.test(M.setFormLink(sv, 'F05', 'https://forms.office.com/Pages/DesignPageV2.aspx?subpage=design&id=Q1w2').error) && /for editing/.test(M.setFormLink(sv, 'F05', 'https://forms.office.com/Pages/AnalysisPage.aspx?id=Q1').error) && M.formLink(sv, 'F05') === '', 'the address of the page where the form is edited is refused: an executive could not answer there');
var svP = M.create(); M.setFormLink(svP, 'F05', 'Here it is: https://forms.office.com/r/Pasted77.\nThanks');
ok(M.formLink(svP, 'F05') === 'https://forms.office.com/r/Pasted77', 'a link pasted with words around it is found');
ok(!M.formStale(svP, 'F05') && (M.setWeight(svP, 'F05', svP.forms.F05.items[0].goalId, 11), M.formStale(svP, 'F05')) && !M.formStale(svP, 'F12') && M.valid(svP), 'when the MBOs change after the form was made, the app knows that the form asks the old questions');
ok(M.setFormLink(svP, 'F05', 'https://forms.office.com/r/Pasted77').entries[0].field === 'Self-review form connected again' && !M.formStale(svP, 'F05'), 'saving the link again after the form was made again clears that');
var svU = M.create(), snapU = M.snapshot(svU); M.addForm(svU, { name: 'New Person', position: 'VP' }); var idU = svU.formOrder[svU.formOrder.length - 1];
M.setFormLink(svU, idU, 'https://forms.office.com/r/NewPerson'); M.undoTo(svU, snapU, 'test'); M.addForm(svU, { name: 'Other Person', position: 'VP' });
ok(M.valid(svU) && M.formLink(svU, svU.formOrder[svU.formOrder.length - 1]) === '', 'when an undo takes an executive away, the link goes too: the next new executive does not get that form');
var csv = FM.linksCsv(sv);
ok(csv.rows === 2 && csv.text.indexOf('"Executive","First name","Position","Link"') > 0 && csv.text.indexOf('"Jim Flynn","Jim","Vice President, Operations","https://forms.office.com/r/AbC123xyz"') > 0, 'the list of links has a row for each executive with a form, with the first name for the greeting of a mail merge');
var svBad0 = M.clone(sv); svBad0.msForms.links.F12.url = 'http://evil.example/x';
ok(!M.valid(svBad0), 'data with a form address that is not Microsoft Forms is not valid');
/* the results workbook of one form, as the table Forms gives */
function resultTable(st, formId, replies) {
  var q = M.formsQuestions(st, formId), f = st.forms[formId], t = [['ID', 'Start time', 'Completion time', 'Email', 'Name'].concat(q.map(function (x) { return x.title; }))];
  replies.forEach(function (rep, i) { t.push([i + 1, rep.when - 0.01, rep.when, 'x@example.com', f.name].concat(q.map(function (x) { var a = rep.fill(x.no) || {}; return a[x.kind] || ''; }))); });
  return t;
}
var tJim = resultTable(sv, 'F12', [{ when: 46722.40, fill: function (no) { return no === 1 ? { result: '99', comment: 'An early try.' } : null; } },
  { when: 46722.60, fill: function (no) { return no === 1 ? { result: ' 104 ', comment: 'Reached in October.\nTwo sites were late.' } : no === 11 ? { comment: 'On track.' } : no === 36 ? { result: '3 sites\ndoing X' } : null; } }]);
tJim.push(new Array(25).fill(''));
var rJim = M.formsReplies(sv, tJim);
ok(!rJim.error && rJim.formId === 'F12' && rJim.label === 'Jim Flynn' && rJim.answers.length === 10, 'the workbook says whose it is by its MBOs: no executive has to be chosen');
ok(rJim.older === 1 && rJim.rows === 2 && rJim.by === 'Jim Flynn' && new Date(rJim.when).getDate() === 1 && new Date(rJim.when).getHours() === 14 && new Date(rJim.when).getMinutes() === 24, 'two replies in one form: the latest counts, and the reply says that there was an earlier one');
eq(rJim.answers[0].result + '|' + rJim.answers[0].comment, '104|Reached in October.\nTwo sites were late.', 'a result and a comment on two lines come back as typed');
eq(rJim.answers.filter(function (a) { return a.no === 36; })[0].result, '3 sites doing X', 'a result is one line');
ok(M.formsReplies(sv, resultTable(sv, 'F12', [])).none === true, 'a workbook with no reply yet says so');
ok(/has the MBOs of Jim Flynn, not of Stacey Breuer/.test(M.formsReplies(sv, tJim, 'F03').error) && M.formsReplies(sv, tJim, 'F12').formId === 'F12', 'opened for another executive, the workbook of Jim Flynn is refused: shared MBOs would fit, and the words would go to the wrong person');
var tNum = M.clone(tJim); tNum[0] = tNum[0].map(function (h, i) { return i < 5 ? h : (i - 4) + '. ' + h; });
ok(M.formsReplies(sv, tNum).formId === 'F12' && M.formsReplies(sv, tNum).answers[0].result === '104', 'headings that kept the number of the question are read too');
var tLong = resultTable(sv, 'F12', [{ when: 46722.5, fill: function (no) { return no === 1 ? { result: new Array(260).join('r'), comment: new Array(1500).join('c') } : no === 2 ? { result: 'short' } : null; } }]), rLong = M.formsReplies(sv, tLong);
ok(rLong.answers[0].cut === true && rLong.answers[0].result.length === 200 && rLong.answers[0].comment.length === 1000 && rLong.answers[1].cut === false && M.matchSelfReply(sv, 'F12', rLong.answers)[0].cut === true, 'an answer longer than the app keeps is marked as shortened');
var tIdOnly = resultTable(sv, 'F12', [{ when: 46722.5, fill: function () { return null; } }]);
ok(M.formsReplies(sv, tIdOnly).none === true, 'a row with a time and a name but no answer is not a reply');
/* two executives with exactly the same MBOs: the name of the workbook tells them apart */
var tw = M.create(); tw.forms.F03.items = M.clone(tw.forms.F12.items);
var tTw = resultTable(tw, 'F12', [{ when: 46722.5, fill: function (no) { return no === 1 ? { result: '1' } : null; } }]);
ok(/2 executives have exactly the MBOs/.test(M.formsReplies(tw, tTw).error) && M.formsReplies(tw, tTw, null, 'MBO self-review 2027 - Jim Flynn(1-1).xlsx').formId === 'F12' && M.formsReplies(tw, tTw, null, 'MBO self-review 2027 - Stacey Breuer(1-3).xlsx').formId === 'F03', 'two executives with the same MBOs: the workbook is told apart by its name, and without a name it asks');
ok(/By its name, this workbook is of the form of Stacey Breuer, not of Jim Flynn/.test(M.formsReplies(tw, tTw, 'F12', 'MBO self-review 2027 - Stacey Breuer(1-3).xlsx').error) && M.formsReplies(tw, tTw, 'F12', 'results.xlsx').formId === 'F12', 'opened for one of them with the name of the other, it is refused; with a name that says nothing, it is taken');
ok(/No MBO in this workbook is an MBO of/.test(M.formsReplies(sv, [['ID', 'Result for MBO 98: x', 'Comment on MBO 98: x'], [1, 'a', 'b']], 'F12').error), 'a workbook with none of the MBOs of the executive is refused');
ok(/not the results workbook of a self-review form/.test(M.formsReplies(sv, [['a', 'b'], [1, 2]]).error) && M.formsReplies(sv, null).error && M.formsReplies(sv, []).error, 'a table that is not the results of a form is refused with a sentence');
var tOdd = resultTable(sv, 'F12', [{ when: 46722.5, fill: function () { return null; } }]); tOdd[0].splice(5, 2);
ok(/not exactly the MBOs of one executive/.test(M.formsReplies(sv, tOdd).error) && M.formsReplies(sv, tOdd, 'F12').formId === 'F12', 'a workbook whose MBOs fit nobody exactly asks to be opened from the page of the executive');
/* accepting: the words go into the self-evaluation, in the Scoring phase only */
var rowsSv = M.matchSelfReply(sv, 'F12', rJim.answers);
eq(rowsSv.filter(function (r) { return r.item && !r.empty; }).length, 3, 'three answers are filled in, seven are left empty');
eq(M.applySelfReply(sv, 'F12', rJim.answers), null, 'in Draft a reply changes nothing');
M.setWeight(sv, 'F12', sv.forms.F12.items[8].goalId, 15); M.setPhase(sv, 'locked');
eq(M.applySelfReply(sv, 'F12', rJim.answers), null, 'nor in the Locked phase');
ok(M.markSelfSent(sv, 'F12').entries[0].field === 'Self-review email copied' && sv.forms.F12.selfSent.who === sv.user && M.valid(sv), 'a copied email is noted on the executive and in the change log');
M.setPhase(sv, 'scoring');
var selfBefore = M.scoreTotal(sv, M.findItem(sv.forms.F12, 'G01'), 'self'), logBefore = sv.log.length;
var ap = M.applySelfReply(sv, 'F12', rJim.answers);
ok(ap && ap.goals === 3 && ap.entries.length === 4, 'in Scoring the reply is accepted: 3 MBOs, 4 texts');
var itSv = M.findItem(sv.forms.F12, 'G01');
eq(itSv.self.result + '|' + itSv.self.comment, '104|Reached in October.\nTwo sites were late.', 'the words are stored in the self-evaluation of that executive for that MBO');
eq(M.scoreTotal(sv, itSv, 'self'), selfBefore, 'the self-evaluation scores are not touched');
ok(M.selfText(M.findItem(sv.forms.F10, 'G01'), 'result') === '', 'another executive with the same MBO has none of it');
ok(sv.log.length === logBefore + 4 && sv.log.slice(-4).every(function (e) { return /received from the executive/.test(e.field) && e.formId === 'F12' && !e.priv; }), 'each text is in the change log, marked as received from the executive');
ok(sv.forms.F12.selfReply && sv.forms.F12.selfReply.who === sv.user, 'the executive is marked as having replied');
eq(M.applySelfReply(sv, 'F12', rJim.answers), null, 'the same reply again changes nothing');
var again = M.formsReplies(sv, resultTable(sv, 'F12', [{ when: 46724, fill: function (no) { return no === 1 ? { result: '107' } : null; } }]));
var rw = M.matchSelfReply(sv, 'F12', again.answers).filter(function (r) { return r.no === 1; })[0];
ok(!rw.same && rw.replaces === '104', 'a later reply shows the words it takes the place of');
eq(M.selfAnswered(sv.forms.F12).done + ' of ' + M.selfAnswered(sv.forms.F12).of, '3 of 10', 'the executive has words for 3 of 10 MBOs');
ok(M.applySelfReply(sv, 'F12', again.answers).goals === 1 && M.selfText(itSv, 'result') === '107' && M.selfText(itSv, 'comment') === 'Reached in October.\nTwo sites were late.', 'the new result is in, and the comment left empty in the later reply is kept');
ok(M.valid(sv), 'the data is valid with the words in it');
ok(M.setSelfText(sv, 'F12', 'G01', 'result', '105 after the audit').entries[0].field === 'Self-evaluation, result', 'an admin corrects a text, and the log does not say "received"');
eq(M.setSelfText(sv, 'F12', 'G01', 'result', '105 after the audit'), null, 'the same text again changes nothing');
eq(M.setSelfText(sv, 'F12', 'G01', 'comment', new Array(3000).join('x')).entries[0].now.length, 1000, 'a comment is kept to 1,000 characters');
var svSnap = M.snapshot(sv); M.setSelfText(sv, 'F12', 'G01', 'result', '106');
ok(M.diff(svSnap, M.snapshot(sv)).some(function (d) { return d.field === 'Self-evaluation, result' && d.old === '105 after the audit' && d.now === '106'; }), 'compare shows a changed text');
M.undoTo(sv, svSnap, 'test');
ok(M.formLink(sv, 'F12') === 'https://forms.office.com/r/AbC123xyz', 'undo does not disconnect a form: the link is a setting, not part of a version');
var roSv = F.build(sv).html;
ok(roSv.indexOf('Self-evaluation, in the words of Jim Flynn:') > 0 && roSv.indexOf('888.75') < 0 && roSv.indexOf('forms.office.com') < 0, 'the read-only copy has the words of the executive, nothing private and no link');
ok(F.build(M.create()).html.indexOf('in the words of') < 0 && X.build(sv).bytes.length > 0, 'in Draft the read-only copy has no such line, and the workbook still builds');
var svBad = M.clone(sv); svBad.forms.F12.items[0].self.result = 5;
ok(!M.valid(svBad), 'a result stored as a number is not valid data');
var svBad2 = M.clone(sv); svBad2.forms.F12.selfSent = 'yesterday';
ok(!M.valid(svBad2), 'a "sent" note that is not a time and a name is not valid data');
ok(M.setFormLink(sv, 'F12', '').entries[0].field === 'Self-review form disconnected' && M.formLink(sv, 'F12') === '' && M.valid(sv), 'a form can be disconnected');
var svDel = M.create(); M.setFormLink(svDel, 'F07', 'https://forms.office.com/r/Zz9'); M.deleteForm(svDel, 'F07');
ok(M.valid(svDel) && M.formLink(svDel, 'F07') === '', 'deleting an executive takes the link of their form with it');

/* --- the master list reads cascaded, shared, individual --- */
var so = M.create();
M.addGoal(so, { title: 'Late cascaded', level: 'cascaded' }); M.addGoal(so, { title: 'Late shared', level: 'shared' });
var order = M.sortedGoals(so).map(function (id) { return so.goals[id].level; });
ok(order.every(function (l, i) { return i === 0 || M.LEVEL_ORDER.indexOf(order[i - 1]) <= M.LEVEL_ORDER.indexOf(l); }), 'grouped by level whatever the order of entry');
eq(order.filter(function (l) { return l === 'cascaded'; }).length, 7, 'the late cascaded MBO sits with the cascaded ones');
eq(M.sortedGoals(so).length, so.goalOrder.length, 'nothing is lost in sorting');
eq(so.goalOrder[so.goalOrder.length - 1], 'G46', 'the stored order is untouched');

/* --- undo puts everything back exactly --- */
var snap = M.snapshot(s), js = JSON.stringify(snap);
M.setGoalField(s, 'G01', 'level', 'individual');
eq(Object.keys(s.goals.G01.regionWeights).length, 0, 'an individual goal has no standard weight');
M.undoTo(s, snap, 'test');
eq(JSON.stringify(M.snapshot(s)), js, 'undo restores level, standard weights and every MBO weight');
snap = M.snapshot(s); js = JSON.stringify(snap);
M.setWeight(s, f02.id, 'G03', 20); M.setRegionWeight(s, 'G03', 'NA', 20);
M.undoTo(s, snap, 'test');
eq(JSON.stringify(M.snapshot(s)), js, 'undo of a standard weight keeps weights set by hand');
eq(s.log[s.log.length - 1].field, 'Change undone', 'the undo itself is logged');

/* --- versions --- */
var v = M.saveVersion(s, 'Test version', false, 'a note');
eq(v.note, 'a note', 'a version keeps its note');
eq(M.lastVersion(s).id, v.id, 'last version');
M.setGoalField(s, 'G03', 'target', 999);
M.setWeight(s, f02.id, 'G02', 12);
var d = M.diff(v.data, M.snapshot(s));
eq(d.length, 2, 'diff: target and weight');
var count = s.versions.length;
M.restoreVersion(s, v.id);
eq(s.goals.G03.target, 300, 'restore brings the target back');
eq(s.versions.length, count + 1, 'restore saves the present first');
eq(M.diff(v.data, M.snapshot(s)).length, 0, 'restored state equals the version');
count = s.versions.length;
ok(M.restoreVersion(s, v.id).same, 'restoring the version you are already on does nothing');
eq(s.versions.length, count, 'and saves no version');
var older = s.versions[0];
var r2 = M.restoreVersion(s, older.id);
eq(r2.kept, null, 'no "before restoring" copy when a saved version already holds the present state');
eq(s.versions.length, count, 'so the history gets no duplicate');
M.setGoalField(s, 'G03', 'target', 555);
M.restoreVersion(s, v.id);
eq(s.versions.length, count + 1, 'a copy is saved when something had changed');
var da = M.snapshot(s), db = M.snapshot(s);
delete db.goals.G01.scores; delete db.goals.G02.regionWeights;
ok(Array.isArray(M.diff(da, db)), 'compare survives goals with missing parts');

/* --- phases --- */
var s2 = M.create();
var p = M.setPhase(s2, 'locked');
ok(p && p.ok === false, 'the year is not locked while an MBO is off 100%');
eq(s2.meta.phase, 'draft', 'still draft');
ok(M.setPhase(s2, 'scoring').ok === false, 'the year moves one phase at a time');
eq(M.setGoalField(s, 'G01', 'fc10', 5), null, 'no forecast in Draft');
p = M.setPhase(s, 'locked');
ok(p.ok, 'lock when all MBOs total 100%');
ok(p.version.auto, 'automatic version at phase change');
eq(M.setGoalField(s, 'G01', 'target', 1), null, 'targets frozen when locked');
eq(M.setWeight(s, f02.id, 'G01', 1), null, 'weights frozen when locked');
ok(M.setGoalField(s, 'G01', 'fc10', 123), 'the forecast is entered while Locked');
eq(M.setScore(s, 'G01', 'self', 'impact', 100, 'F01'), null, 'no scoring before the Scoring phase');
M.setPhase(s, 'scoring');
ok(M.setScore(s, 'G01', 'self', 'impact', 105, 'F01'), 'scores can be entered in Scoring');
ok(M.setScore(s, 'G01', 'self', 'impact', -1, 'F01').error, 'a negative score is refused');
/* each executive has their own self-evaluation, also on an MBO that all of them have (decision 100) */
var selfF2 = M.scoreOf(s, M.findItem(s.forms.F02, 'G01'), 'self').impact;
ok(M.setScore(s, 'G01', 'self', 'impact', 77, 'F01').own, 'a self-evaluation is typed for one executive');
eq(M.scoreOf(s, M.findItem(s.forms.F01, 'G01'), 'self').impact, 77, 'that executive has the new self-evaluation');
eq(M.scoreOf(s, M.findItem(s.forms.F02, 'G01'), 'self').impact, selfF2, 'another executive with the same MBO keeps their own');
eq(M.setScore(s, 'G01', 'self', 'impact', 50), null, 'a self-evaluation with no executive named changes nothing');
/* the private review and the President final are for one executive too: on a shared MBO each is scored for their own part (decision 107) */
var finalF2 = M.scoreTotal(s, M.findItem(s.forms.F02, 'G01'), 'final'), reviewF2 = M.scoreTotal(s, M.findItem(s.forms.F02, 'G01'), 'review');
var rf = M.setScore(s, 'G01', 'final', 'impact', 111, 'F01');
ok(rf && rf.own && rf.forms === 1, 'a President final score is typed for one executive');
eq(M.scoreOf(s, M.findItem(s.forms.F01, 'G01'), 'final').impact, 111, 'that executive has it');
eq(M.scoreTotal(s, M.findItem(s.forms.F02, 'G01'), 'final'), finalF2, 'another executive with the same MBO keeps their own President final');
var rr = M.setScore(s, 'G01', 'review', 'impact', 66, 'F01');
ok(rr && rr.own && s.log[s.log.length - 1].priv === true, 'a private review is typed for one executive, and its log line is private');
eq(M.scoreTotal(s, M.findItem(s.forms.F02, 'G01'), 'review'), reviewF2, 'another executive keeps their own private review');
eq(M.setScore(s, 'G01', 'final', 'impact', 50), null, 'a score with no executive named changes nothing');
ok(s.goals.G01.scores.self === undefined && s.goals.G01.scores.review === undefined && s.goals.G01.scores.final === undefined, 'no score is kept on the MBO itself');
ok(M.SCORE_SETS.every(function (x) { return x.own; }), 'every score set is one for each executive');
ok(M.setGoalField(s, 'G01', 'fc11', 124), 'the forecast can still be entered in Scoring');
eq(M.setGoalField(s, 'G01', 'target', 1), null, 'targets still frozen in Scoring');
var pres = byLabel(s, 'Executive 01');
var fs1 = M.formScore(s, pres.id, 'self');
ok(fs1.complete && fs1.score !== null && fs1.done === 6, 'a complete MBO has a score');
var fs2 = M.formScore(s, f02.id, 'final');
ok(!fs2.complete && fs2.score === null && fs2.partial !== null, 'an incomplete MBO has no score, only a sum so far');
var back = M.setPhase(s, 'locked');
ok(back.ok && back.back, 'moving back is recorded as moving back');
M.setPhase(s, 'scoring');
M.setPhase(s, 'closed');
eq(M.setScore(s, 'G01', 'self', 'impact', 1, 'F01'), null, 'closed year is read-only');

/* --- a change of one executive names the MBO in words, in the log and in a compare --- */
var sn = M.create(), snBefore = M.snapshot(sn);
M.setWeight(sn, 'F03', 'G02', 12);
eq(sn.log.filter(function (e) { return e.kind === 'weight'; }).pop().where, sn.forms.F03.label + ' / ' + M.goalLabel(sn.goals.G02), 'the log says whose weight and of which MBO, with its objective');
ok(M.diff(snBefore, M.snapshot(sn)).some(function (x) { return x.where === sn.forms.F03.label + ' / ' + M.goalLabel(sn.goals.G02) && x.field === 'Weight'; }), 'and so does a compare');

/* --- a paste says what it does with rows that are in the list already, and with extra columns --- */
var sp = M.create();
var pp = M.parseGoalRows(sp.goals.G07.title + '\tInit\tKPI\t5\nBrand new one\t\t\t7\tnot used\nBrand new one\n', sp);
eq(pp.good, 3, 'three rows can be created');
eq(pp.same, 2, 'two of them have an objective that is there already: one in the master list, one in the paste itself');
eq(pp.rows[0].same, M.goalCode(sp.goals.G07), 'the row says which MBO has the same objective');
eq(pp.extra, 1, 'one row has cells after the fourth column');
eq(M.parseGoalRows('Only one\n').same, 0, 'without the data nothing is compared');
ok(M.addGoals(sp, pp.rows, 'individual').goals.length === 3, 'rows with the same objective are still created');

/* --- every log entry has what, who, when --- */
ok(s.log.every(function (e) { return e.who && e.t && e.field && e.where; }), 'log entries are complete');
var s4 = M.create(); s4.note = 'Meeting with Executive 02';
M.setWeight(s4, byLabel(s4, 'Executive 02').id, 'G01', 20);
eq(s4.log[s4.log.length - 2].note, 'Meeting with Executive 02', 'a change made in a meeting carries the meeting');

/* --- HQ Excel --- */
s.formOrder.forEach(function (id) { s.forms[id].items[0].review.impact = 777.25; });      /* a marker: the private review must never reach the file */
s.goals.G01.title = 'Odd <&> "text" ￾ \uD800 end';
s.goals.G02.target = Infinity;
var book = X.build(s);
eq(book.tabs.length, 17, 'one tab per sheet plus the cascade map');
ok(book.bytes[0] === 0x50 && book.bytes[1] === 0x4B, 'workbook is a zip');
eq(X.crc32(new Uint8Array([49, 50, 51, 52, 53, 54, 55, 56, 57])), 0xCBF43926, 'crc32');
var text = Buffer.from(book.bytes).toString('utf8');
ok(text.indexOf('<f>') < 0, 'no formulas in the workbook');
ok(text.indexOf('777.25') < 0, 'the private review is never written');
ok(text.indexOf('Infinity') < 0, 'no Infinity in the workbook');
ok(text.indexOf('￾') < 0 && text.indexOf('&lt;&amp;&gt;') > 0, 'odd characters are removed or escaped');
ok(text.indexOf('Exported ') > 0 && text.indexOf(' by Aaron') > 0, 'every tab says when and by whom it was exported');
ok(book.tabs.every(function (t) { return t.length <= 31; }), 'tab names fit Excel');
var one = X.build(s, f02.id);
eq(one.tabs.length, 1, 'a single-MBO workbook has one tab');
/* the workbook as HQ reads and prints it (decision 101) */
ok(text.indexOf('state="frozen"') > 0 && text.indexOf('xSplit="3" ySplit="7" topLeftCell="D8"') > 0, 'the headings and the first three columns stay in sight');
ok(text.indexOf('_xlnm.Print_Titles') > 0 && text.indexOf("!$A:$C,") > 0 && text.indexOf('!$6:$7') > 0, 'and are repeated on every printed page');
ok(text.indexOf('<brk id="12"') > 0 && text.indexOf('scale="60"') > 0, 'a tab prints two pages wide, and the second page starts at the forecast');
ok(text.indexOf('Page &amp;P of &amp;N') > 0 && text.indexOf(' - Closed phase') > 0, 'every printed page says what it is and which page');
ok(text.indexOf('formatCode') < 0 && text.indexOf('numFmtId="3"') > 0 && text.indexOf('numFmtId="4"') > 0 && text.indexOf('numFmtId="10"') > 0, 'whole numbers and decimals each have a built-in format');
ok(text.indexOf('Not final') < 0, 'a complete year carries no "Not final" note');
var xo = M.create(); M.setWeight(xo, 'F03', 'G02', 12.5);
M.addForm(xo, { name: "O'Brien / Smith: [x]*?'", position: '' }); M.addForm(xo, { name: 'Tracy Schmitz', position: '' });
var bo = X.build(xo), to = Buffer.from(bo.bytes).toString('utf8');
ok(to.indexOf('Not final: the weights of ') > 0, 'a year that does not add up says "Not final" on every tab');
ok(to.indexOf('<v>0.125</v>') > 0, 'a weight of 12.5% is written as it is');
ok(bo.tabs.every(function (t) { return t.length > 0 && t.length <= 31 && !/[\\\/?*\[\]:]/.test(t) && !/^'|'$/.test(t) && t === t.trim() && !/\s\s/.test(t); }), 'tab names are valid for Excel whatever the name of the executive');
ok(bo.tabs.indexOf("O'Brien Smith x") >= 0 && bo.tabs.indexOf('Tracy Schmitz (set 2)') >= 0, 'and stay readable');
eq(bo.tabs.length, new Set(bo.tabs.map(function (t) { return t.toLowerCase(); })).size, 'no two tabs have the same name');
ok(xo.goals.G01.fc10 === 98 && to.indexOf('<v>98</v>') < 0, 'in Draft no forecast is written');
var xl = M.create(); M.setWeight(xl, 'F12', xl.forms.F12.items[8].goalId, 15); M.setPhase(xl, 'locked');
ok(Buffer.from(X.build(xl).bytes).toString('utf8').indexOf('<v>98</v>') > 0, 'from the Locked phase on the forecast is written');
ok(to.indexOf('Standard weight, NA executives') > 0 && to.indexOf('Used by (executives)') > 0 && to.indexOf('Total cascaded weight') > 0, 'the cascade tab names its columns and its total');
ok(to.indexOf('Total cascaded weight') < to.indexOf('Shared between VPs'), 'the cascade total stands before the shared MBOs');
ok(one.fileName.indexOf('Laura Ness Owens') > 0, 'and is named after the sheet');
var draftBook = X.build(M.create());
ok(!draftBook.withScores, 'a draft workbook carries no scores');

/* --- decision 130: what the test users found --- */
/* "agreed" returns when the MBOs are back to exactly what was agreed */
var ag = M.create();
ok(!!ag.forms.F03.agreed && typeof ag.forms.F03.agreed.sig === 'string', 'an agreed executive carries what was agreed');
M.setWeight(ag, 'F03', 'G02', 15);
ok(!ag.forms.F03.agreed && !!ag.forms.F03.agreedWas, 'a changed weight takes the mark away and remembers what was agreed');
eq(M.reagree(ag).length, 0, 'while the MBOs are different, the mark stays away');
M.setWeight(ag, 'F03', 'G02', 10);
var back = M.reagree(ag);
ok(back.length === 1 && back[0].id === 'F03' && !!ag.forms.F03.agreed && !ag.forms.F03.agreedWas, 'the weight back to what was agreed: marked as agreed again');
eq(M.fmtDate(ag.forms.F03.agreed.t), 'Nov 25, 2026', 'with the date of the first agreement');
eq(ag.log[ag.log.length - 1].field, 'Marked as agreed again', 'and a line in the change log');
ok(M.valid(ag), 'the data is still valid with the remembered agreement');
var n0 = M.agreedWith(ag, 'G02').length;
M.setGoalField(ag, 'G02', 'target', 250);
eq(M.agreedWith(ag, 'G02').length, 0, 'a new shared target takes the mark from everyone who had it');
M.setGoalField(ag, 'G02', 'target', 220);
eq(M.reagree(ag).length, n0, 'the old target again: all of them are marked as agreed again');
var ag2 = M.create();
M.setAgreed(ag2, 'F03', false); M.setWeight(ag2, 'F03', 'G02', 14); M.setWeight(ag2, 'F03', 'G02', 10);
ok(M.reagree(ag2).length === 0 && !ag2.forms.F03.agreed, 'a mark removed by an admin does not return by itself');
var ag3 = M.create(); M.setWeight(ag3, 'F03', 'G02', 15); M.setWeight(ag3, 'F03', 'G02', 10);
M.setWeight(ag3, 'F12', ag3.forms.F12.items[8].goalId, 15); M.setPhase(ag3, 'locked');
eq(M.reagree(ag3).length, 0, 'nothing is marked after the lock');
/* an undo names the lines it takes back; the list as a table */
var ul = M.create(), before = M.snapshot(ul), s0 = ul.seq;
M.setWeight(ul, 'F03', 'G02', 15);
var ids = []; for (var ui2 = s0 + 1; ui2 <= ul.seq; ui2++) ids.push(ui2);
var ue = M.undoTo(ul, before, 'Stacey Breuer weight of MBO 02', ids);
ok(ue.undid.length === ids.length && ids.length === 2 && ids.every(function (id) { return M.undone(ul)[id] === ue; }), 'the undo line names the lines it takes back');
ok(M.valid(ul), 'and the data stays valid');
var csv = M.logCsv(ul, ul.log.slice().reverse());
ok(csv.charCodeAt(0) === 0xFEFF && csv.indexOf('"Date","Time","Who","Where","What","Old","New"') === 1, 'the change log table starts with its headings, marked for Excel');
ok(/"Stacey Breuer \/ MBO 02[^\n]*"Undone"/.test(csv), 'a change that was undone says so in the table');
eq(csv.trim().split('\r\n').length, ul.log.length + 1, 'one row for each change');
ok(M.logCsv(ul, [{ t: ul.log[0].t, who: 'A', where: '=1+1', field: 'x "y"', old: '', now: '-3' }]).indexOf('"\'=1+1","x ""y""","","\'-3"') > 0, 'a value that Excel would take for a formula is written as text');
/* one saved version, one time */
var vt = M.create(), vv = vt.versions[0], vl = vt.log.filter(function (e) { return e.kind === 'version' && e.now === vv.name; })[0];
eq(vl.t, vv.t, 'a saved version and its line in the change log show the same time');
/* paste from Excel: what each column is */
var pc = M.parseGoalRows('Reduce claims\tClaims per 100\t6\t5\t4\nLaunch portal\tDealers live\t150\t200\t260');
eq(pc.cols.join(','), 'title,kpi,threshold,target,cap', 'five columns that end in three columns of numbers: objective, KPI, threshold, target, cap');
ok(pc.rows[0].kpi === 'Claims per 100' && pc.rows[0].threshold === 6 && pc.rows[0].target === 5 && pc.rows[0].cap === 4 && pc.good === 2, 'and each number is in its place');
var ph = M.parseGoalRows('KPI\tObjective\tCap (120)\tOwner\tTarget (100)\nDays\tCut time\t34\tJim\t40');
ok(ph.heading && ph.cols.join(',') === 'kpi,title,cap,,target' && ph.rows.length === 1 && ph.rows[0].title === 'Cut time' && ph.rows[0].cap === 34 && ph.rows[0].target === 40 && ph.extra === 1, 'a heading row says what each column is, in any order; a column it does not name is not used');
var pm = M.parseGoalRows('Cut time\tDays\t45\t40\t34', null, ['title', 'kpi', 'target', '', 'target']);
ok(pm.cols.join(',') === 'title,kpi,target,,' && pm.rows[0].target === 45, 'a thing is taken from one column only');
var pn = M.parseGoalRows('Days\t45', null, ['kpi', 'target']);
eq(pn.rows[0].problem, 'No objective', 'without a column for the objective no row is created');
var pt = M.parseGoalRows('A\tK\t1,5\t2\t3', null, ['title', 'kpi', 'threshold', 'target', 'cap']);
eq(pt.rows[0].problem, 'Threshold is not a number', 'a mistyped threshold is named');
var pa = M.create(), pr = M.addGoals(pa, pc.rows, 'individual');
ok(pr.goals.length === 2 && pr.goals[0].threshold === 6 && pr.goals[0].cap === 4 && M.valid(pa), 'pasted thresholds and caps are created with the MBO');
/* an individual MBO goes to one executive from the master list */
var ind = pr.goals[0].id, ri = M.setCarriers(pa, ind, ['F05']);
ok(ri && ri.added.length === 1 && M.weightOf(pa, pa.forms.F05, M.findItem(pa.forms.F05, ind)) === 0, 'an individual MBO is given to one executive, at 0%');
ok(!!M.setCarriers(pa, ind, ['F05', 'F06']).error, 'and to one only');

if (process.argv[2]) {
  fs.writeFileSync(path.join(process.argv[2], 'sample-scoring.xlsx'), Buffer.from(X.build((function () { var z = M.create(); var f = byLabel(z, 'Executive 12'); M.setWeight(z, f.id, firstInd(z, f).goalId, 15); M.setPhase(z, 'locked'); M.setPhase(z, 'scoring'); return z; })()).bytes));
  fs.writeFileSync(path.join(process.argv[2], 'sample-draft.xlsx'), Buffer.from(draftBook.bytes));
}

console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 2 : 0);
