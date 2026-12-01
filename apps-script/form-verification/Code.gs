/**
 * Form submissions: document verification for the Registrar Office.
 *
 * A standalone project that opens the Form's response Sheet by its ID (SHEET_ID). It
 *   1. moves each student's uploaded files into "<UID> - <Full Name>" under the root folder (onFormSubmit),
 *   2. serves the dashboard: list of submissions, one student, and saving a verification (Web App),
 *   3. keeps verification results in a separate "Verification" tab. Form response columns are never changed
 *      (only a "Folder Link" column is added at the end).
 *
 * Columns are found by header text, never by position. Question numbers like "1. 10th Marksheet" are ignored.
 * Files are never shared or made public; staff open them with their own university accounts.
 */

var SHEET_ID = '17IKeMEK9pWV19Spj5mzgmABSo1r5MDsemg7qcUNv7S8'; // "Student Document Verification – Registrar Office (Responses)"
var ROOT_FOLDER_ID = '10cOAoQXy3DOq2bzAUpAtY4ZsRH9ACxSq';
var VERIFY_SHEET = 'Verification';
var VERIFY_HEADERS = ['UID', 'Document', 'Status', 'Remarks', 'Verified By', 'Verified On'];
var FOLDER_HEADER = 'Folder Link';
var TZ = 'Asia/Kolkata';

// key: the start of the question title after normalize_(). when: always | notGeneral | pg | optional.
var DOCUMENTS = [
  { name: '10th Marksheet', key: '10th marksheet', when: 'always' },
  { name: '12th Marksheet', key: '12th marksheet', when: 'always' },
  { name: 'Transfer Certificate', key: 'transfer certificate', when: 'always' },
  { name: 'Migration Certificate', key: 'migration certificate', when: 'always' },
  { name: 'Character Certificate', key: 'character certificate', when: 'always' },
  { name: 'APAAR ID Card', key: 'apaar id card', when: 'always' },
  { name: 'Student Aadhaar', key: 'student aadhaar', when: 'always' },
  { name: "Father's Aadhaar", key: 'fathers aadhaar', when: 'always' },
  { name: "Mother's Aadhaar", key: 'mothers aadhaar', when: 'always' },
  { name: 'Anti-Ragging Undertaking', key: 'anti ragging', when: 'always' },
  { name: 'Passport Size Photograph', key: 'passport size photo', when: 'always' },
  { name: 'Caste Certificate', key: 'caste certificate', when: 'notGeneral' },
  { name: 'Graduation Marksheets', key: 'graduation marksheet', when: 'pg' },
  { name: 'Graduation Degree/Provisional Certificate', key: 'graduation degree', when: 'pg' },
  { name: 'Gap Certificate', key: 'gap certificate', when: 'optional' }, // UG and PG sections each have one
];

var FIELDS = {
  uid: 'student uid',
  name: 'full name',
  father: 'fathers name',
  mother: 'mothers name',
  dob: 'date of birth',
  gender: 'gender',
  mobile: 'mobile number',
  course: 'course',
  branch: 'branch',
  year: 'year of admission',
  apaar: 'apaar id number',
  category: 'category',
  level: ['program level', 'are you a ug or pg'], // several titles allowed
};

// ---------- Pure helpers (tested in src/lib/formVerificationScript.test.ts) ----------

/** "3. Father's Aadhaar (PDF)" -> "fathers aadhaar pdf" */
function normalize_(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/^\s*(q\s*)?\d+\s*[.):-]\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mapColumns_(headers) {
  var norm = headers.map(normalize_);
  var starts = function (key) {
    return norm.reduce(function (out, h, i) { if (h.indexOf(key) === 0) out.push(i); return out; }, []);
  };
  var fields = {};
  Object.keys(FIELDS).forEach(function (k) {
    var c = [].concat(FIELDS[k]).reduce(function (all, key) { return all.concat(starts(key)); }, []);
    fields[k] = c.length ? c[0] : -1;
  });
  return {
    timestamp: norm.indexOf('timestamp'),
    folder: headers.map(String).indexOf(FOLDER_HEADER),
    fields: fields,
    docs: DOCUMENTS.map(function (d) { return { doc: d, cols: starts(d.key) }; }),
  };
}

/** Drive file ids from a file-upload answer ("https://drive.google.com/open?id=X, https://...") */
function fileIds_(cell) {
  var ids = [], re = /(?:[?&]id=|\/d\/)([\w-]{10,})/g, m;
  while ((m = re.exec(String(cell == null ? '' : cell)))) ids.push(m[1]);
  return ids;
}

function cleanUid_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase();
}

function applies_(when, category, level) {
  if (when === 'always') return true;
  if (when === 'notGeneral') return /\S/.test(category || '') && !/^\s*general/i.test(category);
  if (when === 'pg') return /^\s*(pg|post)/i.test(level || '');
  return false; // optional: counted only when uploaded
}

/**
 * One row's documents with their current check. A check made before this submission does not count,
 * so a resubmitted (new) file goes back to Pending.
 */
function documentsOf_(row, map, checks, submittedAt) {
  var category = cell_(row, map.fields.category), level = cell_(row, map.fields.level);
  // A document the Form does not ask for is left out, not shown as Missing.
  return map.docs.filter(function (d) { return d.cols.length; }).map(function (d) {
    var files = [];
    d.cols.forEach(function (c) { files = files.concat(fileIds_(row[c])); });
    var check = checks[d.doc.name];
    if (check && check.at < submittedAt) check = null;
    var status = files.length ? (check ? check.status : 'Pending') : applies_(d.doc.when, category, level) ? 'Missing' : 'Not applicable';
    return {
      name: d.doc.name,
      files: files,
      status: status,
      remarks: files.length && check ? check.remarks : '',
      verifiedBy: files.length && check ? check.by : '',
      verifiedOn: files.length && check ? new Date(check.at).toISOString() : '',
    };
  });
}

/** Pending: nothing checked. Rejected: any rejected. Verified: every applicable document verified. */
function overallStatus_(docs) {
  var live = docs.filter(function (d) { return d.status !== 'Not applicable'; });
  if (live.some(function (d) { return d.status === 'Rejected'; })) return 'Rejected';
  if (!live.some(function (d) { return d.status === 'Verified'; })) return 'Pending';
  return live.every(function (d) { return d.status === 'Verified'; }) ? 'Verified' : 'In Progress';
}

/** A Sheet treats text starting with = + - @ as a formula. */
function safeText_(s, max) {
  var t = String(s == null ? '' : s).trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function cell_(row, col) {
  if (col < 0) return '';
  var v = row[col];
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'dd/MM/yyyy');
  return String(v == null ? '' : v).trim();
}

function time_(v) {
  if (v instanceof Date) return v.getTime();
  var t = Date.parse(v);
  return isNaN(t) ? 0 : t;
}

// ---------- Sheet access ----------

function ss_() {
  return SpreadsheetApp.openById(SHEET_ID);
}

function responseSheet_() {
  var ss = ss_();
  var linked = ss.getSheets().filter(function (s) { return s.getFormUrl(); });
  return linked[0] || ss.getSheets()[0];
}

function verifySheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(VERIFY_SHEET);
  if (!sh) {
    sh = ss.insertSheet(VERIFY_SHEET);
    sh.appendRow(VERIFY_HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Latest check per UID and document. Rows are appended in time order, so a later row wins. */
function loadChecks_() {
  var v = verifySheet_().getDataRange().getValues(), out = {};
  for (var i = 1; i < v.length; i++) {
    var uid = cleanUid_(v[i][0]);
    if (!uid) continue;
    (out[uid] = out[uid] || {})[v[i][1]] = { status: String(v[i][2]), remarks: String(v[i][3]), by: String(v[i][4]), at: time_(v[i][5]) };
  }
  return out;
}

/** Every submission grouped by UID, newest first. */
function submissions_() {
  var values = responseSheet_().getDataRange().getValues();
  var map = mapColumns_(values[0]);
  if (map.fields.uid < 0) throw new Error('No "Student UID" question found in the response sheet. Run checkHeaders.');
  var byUid = {};
  for (var r = 1; r < values.length; r++) {
    var uid = cleanUid_(values[r][map.fields.uid]);
    if (!uid) continue;
    (byUid[uid] = byUid[uid] || []).push({ row: values[r], at: time_(values[r][map.timestamp]), rowNumber: r + 1 });
  }
  Object.keys(byUid).forEach(function (u) { byUid[u].sort(function (a, b) { return b.at - a.at; }); });
  return { map: map, byUid: byUid };
}

// ---------- Web App (called only by the dashboard server) ----------

function doGet(e) {
  return respond_(function () {
    auth_(e.parameter.token);
    if (e.parameter.action === 'list') return { ok: true, students: listSubmissions_() };
    if (e.parameter.action === 'student') return getStudent_(e.parameter.uid);
    throw new Error('Unknown action');
  });
}

function doPost(e) {
  return respond_(function () {
    var body = JSON.parse(e.postData.contents);
    auth_(body.token);
    if (body.action === 'verify') return saveCheck_(body);
    throw new Error('Unknown action');
  });
}

function respond_(fn) {
  var out;
  try { out = fn(); } catch (err) { out = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function auth_(token) {
  var want = PropertiesService.getScriptProperties().getProperty('DASHBOARD_TOKEN');
  if (!want || String(token || '') !== want) throw new Error('Not allowed');
}

function listSubmissions_() {
  var s = submissions_(), checks = loadChecks_(), f = s.map.fields;
  return Object.keys(s.byUid).map(function (uid) {
    var latest = s.byUid[uid][0];
    var docs = documentsOf_(latest.row, s.map, checks[uid] || {}, latest.at);
    var live = docs.filter(function (d) { return d.status !== 'Not applicable'; });
    return {
      uid: uid,
      name: cell_(latest.row, f.name),
      course: cell_(latest.row, f.course),
      category: cell_(latest.row, f.category),
      level: cell_(latest.row, f.level),
      submittedAt: latest.at ? new Date(latest.at).toISOString() : '',
      status: overallStatus_(docs),
      verified: live.filter(function (d) { return d.status === 'Verified'; }).length,
      applicable: live.length,
      submissions: s.byUid[uid].length,
    };
  });
}

function getStudent_(uidParam) {
  var uid = cleanUid_(uidParam);
  if (!uid) throw new Error('Enter a UID');
  var s = submissions_(), subs = s.byUid[uid];
  if (!subs) return { ok: false, error: 'No form submission found for ' + uid };
  var checks = loadChecks_()[uid] || {}, latest = subs[0], f = s.map.fields;
  var details = {};
  Object.keys(FIELDS).forEach(function (k) { details[k] = cell_(latest.row, f[k]); });
  var withFiles = function (docs) {
    return docs.map(function (d) {
      d.files = d.files.map(function (id) {
        var name = '';
        try { name = DriveApp.getFileById(id).getName(); } catch (err) { name = '(file not found)'; }
        return { id: id, name: name, url: 'https://drive.google.com/file/d/' + id + '/view' };
      });
      return d;
    });
  };
  var docs = withFiles(documentsOf_(latest.row, s.map, checks, latest.at));
  return {
    ok: true,
    student: {
      uid: uid,
      details: details,
      submittedAt: latest.at ? new Date(latest.at).toISOString() : '',
      folder: cell_(latest.row, s.map.folder),
      status: overallStatus_(docs),
      documents: docs,
      older: subs.slice(1).map(function (o) {
        return {
          submittedAt: o.at ? new Date(o.at).toISOString() : '',
          documents: withFiles(documentsOf_(o.row, s.map, {}, o.at)).filter(function (d) { return d.files.length; }),
        };
      }),
    },
  };
}

function saveCheck_(b) {
  var uid = cleanUid_(b.uid);
  var doc = DOCUMENTS.filter(function (d) { return d.name === b.document; })[0];
  if (!doc) throw new Error('Unknown document');
  if (b.status !== 'Verified' && b.status !== 'Rejected') throw new Error('Status must be Verified or Rejected');
  var staff = safeText_(b.staff, 60), remarks = safeText_(b.remarks, 500);
  if (!staff) throw new Error('Enter your name first');
  if (b.status === 'Rejected' && !remarks) throw new Error('Write why the document is rejected');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var s = submissions_(), subs = s.byUid[uid];
    if (!subs) throw new Error('No form submission found for ' + uid);
    var now = new Date();
    verifySheet_().appendRow([uid, doc.name, b.status, remarks, staff, now]);
    var checks = loadChecks_()[uid] || {};
    var docs = documentsOf_(subs[0].row, s.map, checks, subs[0].at);
    return {
      ok: true,
      document: { name: doc.name, status: b.status, remarks: remarks, verifiedBy: staff, verifiedOn: now.toISOString() },
      status: overallStatus_(docs),
    };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Moving files into per-student folders ----------

/** Installable trigger (setup() adds it): runs after every form submission. */
function onFormSubmit(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { organizeRow_(e.range.getRow()); } finally { lock.releaseLock(); }
}

function folderColumn_(sheet) {
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var i = headers.indexOf(FOLDER_HEADER);
  if (i >= 0) return i + 1;
  sheet.getRange(1, headers.length + 1).setValue(FOLDER_HEADER);
  return headers.length + 1;
}

function organizeRow_(rowNumber) {
  var sheet = responseSheet_();
  var folderCol = folderColumn_(sheet);
  var lastCol = sheet.getLastColumn();
  var map = mapColumns_(sheet.getRange(1, 1, 1, lastCol).getValues()[0]);
  var row = sheet.getRange(rowNumber, 1, 1, lastCol).getValues()[0];
  var uid = cleanUid_(row[map.fields.uid]);
  if (!uid) return;
  var name = cell_(row, map.fields.name).replace(/[\\/]+/g, ' ').replace(/\s+/g, ' ');
  var folderName = uid + ' - ' + name;
  var root = DriveApp.getFolderById(ROOT_FOLDER_ID);
  var found = root.getFoldersByName(folderName);
  var folder = found.hasNext() ? found.next() : root.createFolder(folderName);

  map.docs.forEach(function (d) {
    d.cols.forEach(function (c) {
      fileIds_(row[c]).forEach(function (id) {
        try {
          var file = DriveApp.getFileById(id);
          file.moveTo(folder);
          var prefix = d.doc.name.replace(/\//g, '-') + ' - ';
          if (file.getName().indexOf(prefix) !== 0) file.setName(prefix + file.getName());
        } catch (err) {
          console.warn('Row ' + rowNumber + ', ' + d.doc.name + ': ' + err);
        }
      });
    });
  });
  sheet.getRange(rowNumber, folderCol).setValue(folder.getUrl());
}

/** One-time: organize every response that has no Folder Link yet. Re-run if it stops at the time limit. */
function organizeAll() {
  var started = Date.now(), sheet = responseSheet_();
  var folderCol = folderColumn_(sheet);
  var links = sheet.getRange(1, folderCol, sheet.getLastRow(), 1).getValues();
  var done = 0, left = 0;
  for (var r = 2; r <= links.length; r++) {
    if (links[r - 1][0]) continue;
    if (Date.now() - started > 5 * 60 * 1000) { left++; continue; }
    organizeRow_(r);
    done++;
  }
  console.log('Organized ' + done + ' responses.' + (left ? ' ' + left + ' left: run organizeAll again.' : ' All done.'));
}

// ---------- Setup ----------

/** Run once: creates the token, the Verification tab and the form-submit trigger. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DASHBOARD_TOKEN')) props.setProperty('DASHBOARD_TOKEN', Utilities.getUuid() + Utilities.getUuid().slice(0, 8));
  verifySheet_();
  folderColumn_(responseSheet_());
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'onFormSubmit') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onFormSubmit').forSpreadsheet(ss_()).onFormSubmit().create();
  checkHeaders();
  console.log('Setup done. Dashboard token (keep it private): ' + props.getProperty('DASHBOARD_TOKEN'));
}

/** Logs which questions were found. Run after changing the Form. */
function checkHeaders() {
  var map = mapColumns_(responseSheet_().getRange(1, 1, 1, responseSheet_().getLastColumn()).getValues()[0]);
  var missing = Object.keys(FIELDS).filter(function (k) { return map.fields[k] < 0; }).map(function (k) { return FIELDS[k]; })
    .concat(map.docs.filter(function (d) { return !d.cols.length; }).map(function (d) { return d.doc.name; }));
  if (map.timestamp < 0) missing.push('Timestamp');
  console.log(missing.length ? 'NOT FOUND (rename the question or tell the developer): ' + missing.join(', ') : 'All questions found.');
}
