/**
 * West Lake Wildcats JV Baseball: calendar fundraiser backend.
 *
 * This runs inside a Google Sheet (Extensions > Apps Script). It keeps the roster
 * and every claimed date in the sheet, and answers the fundraiser web page.
 * Setup steps are in fundraiser/README.md.
 *
 * Tabs it creates:
 *   Players - one row per player: link ID, name shown on the site, parent's Venmo username.
 *   Claims  - one row per claimed date, plus one row per bonus gift (Day column says "Bonus").
 *             Tick "Paid?" when the Venmo payment arrives. Delete a row to reopen that date.
 *             Add a row by hand for cash gifts.
 *   Totals  - pledged and paid per player (formulas, no need to edit).
 */

const API_VERSION = 2; // 2 = supports bonus gifts
const DAYS = 31;
const MAX_BONUS = 10000;
const MAX_BONUS_ITEMS = 4;
const PLAYERS_TAB = 'Players';
const CLAIMS_TAB = 'Claims';
const TOTALS_TAB = 'Totals';
const TOTALS_ROWS = 60; // room for roster changes

// Starting roster. After setup() has run, edit the Players tab instead of this list.
const STARTING_ROSTER = [
  ['austin-f', 'Austin F.'],
  ['hudson-f', 'Hudson F.'],
  ['grayson-s', 'Grayson S.'],
  ['joe-s', 'Joe S.'],
  ['tobin-w', 'Tobin W.'],
  ['chase-d', 'Chase D.'],
  ['whitaker-m', 'Whitaker M.'],
  ['luke-v', 'David Luke V.'],
  ['tanner-j', 'Tanner J.'],
  ['joseph-a', 'Joseph A.'],
  ['anthony-a', 'Anthony A.'],
  ['luke-h', 'Luke H.'],
];

/** Run this once from the Apps Script editor to create the tabs. Safe to run again. */
function setup() {
  ensureTabs_();
}

/** The web page reads the roster and claimed dates from here. */
function doGet() {
  try {
    ensureTabs_();
    return json_(readData_());
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

/** The web page sends { action: "claim", player, days: [..], bonus: [amounts], name } here. */
function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  if (!body || body.action !== 'claim') return json_({ ok: false, error: 'bad_request' });

  const playerId = String(body.player || '').trim().toLowerCase();
  const name = cleanName_(body.name);
  const days = cleanDays_(body.days);
  const bonus = cleanBonus_(body.bonus);
  if (bonus === null) return json_({ ok: false, error: 'bad_bonus' });
  if (!name) return json_({ ok: false, error: 'name_required' });
  if (!days.length && !bonus.length) return json_({ ok: false, error: 'no_days' });

  // One claim at a time, so two people can't grab the same date.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json_({ ok: false, error: 'busy' });
  try {
    ensureTabs_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const player = readPlayers_(ss).find((p) => p.id === playerId);
    if (!player) return json_({ ok: false, error: 'unknown_player' });
    if (!player.venmo) return json_({ ok: false, error: 'not_open' });

    const takenDays = {};
    readClaims_(ss).forEach((c) => { if (c.player === playerId) takenDays[c.day] = true; });
    const taken = days.filter((d) => takenDays[d]);
    if (taken.length) {
      const fresh = readData_();
      return json_({ ok: false, error: 'taken', taken: taken, players: fresh.players, claims: fresh.claims });
    }

    const sheet = ss.getSheetByName(CLAIMS_TAB);
    const now = new Date();
    const rows = days.map((d) => [now, player.id, player.name, d, d, name, false, ''])
      .concat(bonus.map((amount) => [now, player.id, player.name, 'Bonus', amount, name, false, '']));
    const start = sheet.getLastRow() + 1;
    sheet.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
    sheet.getRange(start, 7, rows.length, 1).insertCheckboxes();
    SpreadsheetApp.flush();

    const total = days.concat(bonus).reduce((a, b) => a + b, 0);
    return json_({ ok: true, player: player.id, days: days, bonus: bonus, total: total });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------------- */

function readData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  // Donor names stay in the sheet; the public page only needs which dates are taken.
  return {
    ok: true,
    version: API_VERSION,
    players: readPlayers_(ss),
    claims: readClaims_(ss).map((c) => ({ player: c.player, day: c.day })),
    bonus: readBonus_(ss),
  };
}

function readBonus_(ss) {
  const sheet = ss.getSheetByName(CLAIMS_TAB);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getDataRange().getValues().slice(1)
    .filter((r) => String(r[3] || '').trim().toLowerCase() === 'bonus')
    .map((r) => ({ player: String(r[1] || '').trim().toLowerCase(), amount: Math.round(Number(r[4]) * 100) / 100 }))
    .filter((b) => b.player && isFinite(b.amount) && b.amount > 0);
}

function readPlayers_(ss) {
  const sheet = ss.getSheetByName(PLAYERS_TAB);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const seen = {};
  const out = [];
  sheet.getDataRange().getValues().slice(1).forEach((r) => {
    const id = String(r[0] || '').trim().toLowerCase();
    const name = String(r[1] || '').trim().slice(0, 40);
    const venmo = String(r[2] || '').trim().replace(/^@+/, '').replace(/\s+/g, '');
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || !name || seen[id]) return;
    seen[id] = true;
    out.push({ id: id, name: name, venmo: /^[A-Za-z0-9_-]{2,40}$/.test(venmo) ? venmo : '' });
  });
  return out;
}

function readClaims_(ss) {
  const sheet = ss.getSheetByName(CLAIMS_TAB);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getDataRange().getValues().slice(1)
    .map((r) => ({
      player: String(r[1] || '').trim().toLowerCase(),
      day: Number(r[3]),
      name: cleanName_(r[5]),
    }))
    .filter((c) => c.player && Number.isInteger(c.day) && c.day >= 1 && c.day <= DAYS);
}

function cleanName_(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[=+\-@'\s]+/, '') // never let a name start like a spreadsheet formula
    .slice(0, 40)
    .trim();
}

function cleanDays_(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = {};
  const out = [];
  list.forEach((v) => {
    const d = Number(v);
    if (Number.isInteger(d) && d >= 1 && d <= DAYS && !seen[d]) { seen[d] = true; out.push(d); }
  });
  return out.sort((a, b) => a - b);
}

/** Bonus gifts: whole dollars from $1 to MAX_BONUS. Returns null if anything is invalid. */
function cleanBonus_(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_BONUS_ITEMS) return null;
  const out = [];
  for (let i = 0; i < value.length; i++) {
    const amount = Number(value[i]);
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_BONUS) return null;
    out.push(amount);
  }
  return out;
}

function ensureTabs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!ss.getSheetByName(PLAYERS_TAB)) {
    const sheet = ss.insertSheet(PLAYERS_TAB);
    const header = ['Player ID (used in links)', 'Name shown on the site', "Parent's Venmo username (no @)"];
    const rows = [header].concat(STARTING_ROSTER.map((r) => [r[0], r[1], '']));
    sheet.getRange(1, 1, rows.length, 3).setValues(rows);
    sheet.getRange(1, 1, 1, 3).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, 3, 230);
  }

  if (!ss.getSheetByName(CLAIMS_TAB)) {
    const sheet = ss.insertSheet(CLAIMS_TAB);
    const header = ['Claimed at', 'Player ID', 'Player', 'Day', 'Amount', 'Donor name', 'Paid?', 'Notes'];
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange('E:E').setNumberFormat('$#,##0');
  }

  if (!ss.getSheetByName(TOTALS_TAB)) {
    const sheet = ss.insertSheet(TOTALS_TAB);
    const header = ['Player', 'Dates taken', 'Pledged', 'Paid', 'Still owed'];
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    const formulas = [];
    for (let r = 2; r <= TOTALS_ROWS + 1; r++) {
      const id = PLAYERS_TAB + '!A' + r;
      const blank = 'IF(' + id + '="","",';
      formulas.push([
        '=' + blank + PLAYERS_TAB + '!B' + r + ')',
        '=' + blank + 'COUNTIFS(' + CLAIMS_TAB + '!B:B,' + id + ',' + CLAIMS_TAB + '!D:D,">=1"))',
        '=' + blank + 'SUMIF(' + CLAIMS_TAB + '!B:B,' + id + ',' + CLAIMS_TAB + '!E:E))',
        '=' + blank + 'SUMIFS(' + CLAIMS_TAB + '!E:E,' + CLAIMS_TAB + '!B:B,' + id + ',' + CLAIMS_TAB + '!G:G,TRUE))',
        '=' + blank + 'C' + r + '-D' + r + ')',
      ]);
    }
    sheet.getRange(2, 1, formulas.length, 5).setFormulas(formulas);
    sheet.getRange('C:E').setNumberFormat('$#,##0');
    sheet.getRange('G1:G2').setValues([['Team pledged'], ['Team paid']]).setFontWeight('bold');
    sheet.getRange('H1:H2').setFormulas([['=SUM(C2:C' + (TOTALS_ROWS + 1) + ')'], ['=SUM(D2:D' + (TOTALS_ROWS + 1) + ')']]).setNumberFormat('$#,##0');
    sheet.setFrozenRows(1);
  }

  // Remove the empty starter tab Google adds to new spreadsheets.
  const starter = ss.getSheetByName('Sheet1');
  if (starter && starter.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(starter);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
