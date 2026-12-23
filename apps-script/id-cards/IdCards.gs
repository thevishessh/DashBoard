/**
 * Registrar dashboard: ID cards. Sends the "Student ID Card Data 2026" Sheet to the dashboard's ID cards module.
 *
 * Add this as a second file (IdCards.gs) in the dashboard's LIVE sync project (the one bound to
 * "Verification Student 2026"): it reuses that file's DASHBOARD, SYNC_TOKEN and post_(). Then choose
 * "setupIdCards" and press Run once. After that it sends the Sheet every 5 minutes when it has changed.
 *
 * Every tab with a "UID" header is read: UID, NAME, PRINTING STATUS, DELIVERED TO DEPT. (found by header text).
 * Summary tabs without a UID column ("All Programme") are skipped. The dashboard replaces its copy each time.
 */
const ID_CARD_SHEET_ID = "1xTrQ92mO2uukOU9MXOuB59arD6ej4q38c708qC86j9M";
const ID_CARD_HEADERS = { uid: /^uid/i, name: /^name$/i, printing: /^printing status/i, delivered: /^delivered/i };

/** Every card row in the Sheet, as { uid, name, programme, printing, delivered }. */
function idCardRows_() {
  const cards = [];
  SpreadsheetApp.openById(ID_CARD_SHEET_ID).getSheets().forEach(function (sheet) {
    const lastRow = sheet.getLastRow(), lastCol = Math.min(sheet.getLastColumn(), 30);
    if (lastRow < 2 || lastCol < 2) return;
    const values = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
    // The header row is the first of the top 10 rows with a "UID" cell.
    let head = -1, cols = {};
    for (let r = 0; r < Math.min(10, values.length) && head < 0; r++) {
      const found = {};
      values[r].forEach(function (h, i) {
        Object.keys(ID_CARD_HEADERS).forEach(function (k) {
          if (found[k] === undefined && ID_CARD_HEADERS[k].test(String(h).trim())) found[k] = i;
        });
      });
      if (found.uid !== undefined) { head = r; cols = found; }
    }
    if (head < 0) return;
    const cell = function (row, k) { return cols[k] === undefined ? "" : String(row[cols[k]]).trim(); };
    for (let r = head + 1; r < values.length; r++) {
      const uid = cell(values[r], "uid").replace(/\s+/g, "");
      if (!uid) continue;
      cards.push({ uid: uid, name: cell(values[r], "name"), programme: sheet.getName().trim(), printing: cell(values[r], "printing"), delivered: cell(values[r], "delivered") });
    }
  });
  return cards;
}

/** Sends every card when the Sheet changed since the last send; force=true always sends. */
function syncIdCards(force) {
  const modified = DriveApp.getFileById(ID_CARD_SHEET_ID).getLastUpdated().toISOString();
  const props = PropertiesService.getScriptProperties();
  if (force !== true && props.getProperty("idCardsSent") === modified) return "unchanged";
  const cards = idCardRows_();
  const res = post_("/api/sync/id-cards", "application/json", JSON.stringify({ cards: cards }), {});
  if (res.getResponseCode() === 200) {
    props.setProperty("idCardsSent", modified);
    console.log("ID cards -> dashboard: " + res.getContentText());
    return "sent";
  }
  // An error, not a log line: Google emails the owner when a trigger fails.
  throw new Error("ID card sync failed (" + res.getResponseCode() + "): " + res.getContentText().slice(0, 300));
}

/** Run once: adds the 5-minute ID card trigger (leaves the live-sync triggers alone) and sends the Sheet now. */
function setupIdCards() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "syncIdCards") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("syncIdCards").timeBased().everyMinutes(5).create();
  console.log(syncIdCards(true));
}
