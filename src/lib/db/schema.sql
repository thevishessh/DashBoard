-- Registrar dashboard schema. Safe to re-run: every statement is idempotent.

-- Students: ONLY the allow-listed columns from the workbook (see src/config/columns.ts).
-- Caste, religion, address, DOB, blood group and parents' names are never stored here.
CREATE TABLE IF NOT EXISTS students (
  uid            text PRIMARY KEY,
  name           text NOT NULL,
  program        text NOT NULL,
  short_program  text NOT NULL DEFAULT '',
  institute      text NOT NULL,
  cluster        text NOT NULL DEFAULT '',
  semester       text NOT NULL DEFAULT '',
  raw_status     text NOT NULL DEFAULT '',
  fee_status     text NOT NULL DEFAULT '',
  residence      text NOT NULL DEFAULT '',
  imported_at    timestamptz NOT NULL DEFAULT now()
);

-- One row describing the last import (counts shown in "Data notes").
CREATE TABLE IF NOT EXISTS import_meta (
  id          int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  audit       jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);

-- Complaints and requests raised by students through the QR form.
CREATE TABLE IF NOT EXISTS requests (
  id            bigserial PRIMARY KEY,
  ref           text GENERATED ALWAYS AS ('REQ-' || lpad(id::text, 6, '0')) STORED UNIQUE,
  uid           text NOT NULL REFERENCES students(uid),
  category      text NOT NULL,
  subject       text NOT NULL,
  details       text NOT NULL,
  contact_phone text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'Open',
  staff_note    text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS requests_status_idx ON requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_uid_idx ON requests (uid, created_at DESC);

-- Every status change or note, with who made it.
CREATE TABLE IF NOT EXISTS request_events (
  id          bigserial PRIMARY KEY,
  request_id  bigint NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  actor       text NOT NULL,
  from_status text NOT NULL DEFAULT '',
  to_status   text NOT NULL DEFAULT '',
  note        text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS request_events_request_idx ON request_events (request_id, at);

-- Added later: pending documents note and the two dates from the program tabs.
ALTER TABLE students ADD COLUMN IF NOT EXISTS pending_docs text NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS verified_on  text NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS pending_due  text NOT NULL DEFAULT '';

-- Every change of a student's verification status: what it was, what it became, who changed it, when.
-- Filled by live edits from the Google Sheet (actor = the editor's email) and by full syncs (actor '').
CREATE TABLE IF NOT EXISTS status_events (
  id          bigserial PRIMARY KEY,
  uid         text NOT NULL,
  from_status text NOT NULL DEFAULT '',
  to_status   text NOT NULL DEFAULT '',
  actor       text NOT NULL DEFAULT '',
  source      text NOT NULL DEFAULT '',
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS status_events_at_idx ON status_events (at DESC);

-- Complaints from every batch: a request no longer needs the student in our list.
-- The student's own name and program are kept with the request; batch comes from the UID's first two digits.
ALTER TABLE requests DROP CONSTRAINT IF EXISTS requests_uid_fkey;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS student_name    text NOT NULL DEFAULT '';
ALTER TABLE requests ADD COLUMN IF NOT EXISTS student_program text NOT NULL DEFAULT '';
ALTER TABLE requests ADD COLUMN IF NOT EXISTS batch           text NOT NULL DEFAULT '';
ALTER TABLE requests ADD COLUMN IF NOT EXISTS ip_hash         text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS requests_ip_idx ON requests (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_phone_idx ON requests (contact_phone, created_at DESC);

-- Document verification queue: one token per student per day (India time), called one at a time.
-- status: waiting -> serving -> verified | absent. Token numbers restart at 1 each day.
CREATE TABLE IF NOT EXISTS queue_tokens (
  id         bigserial PRIMARY KEY,
  day        date NOT NULL,
  token      int  NOT NULL,
  uid        text NOT NULL,
  phone      text NOT NULL,
  docs       text[] NOT NULL DEFAULT '{}',
  status     text NOT NULL DEFAULT 'waiting',
  created_at timestamptz NOT NULL DEFAULT now(),
  called_at  timestamptz,
  done_at    timestamptz,
  done_by    text NOT NULL DEFAULT '',
  UNIQUE (day, token)
);
-- At most one active token per student, and at most one student at the desk, per day.
CREATE UNIQUE INDEX IF NOT EXISTS queue_tokens_active_uid ON queue_tokens (day, uid) WHERE status IN ('waiting', 'serving');
CREATE UNIQUE INDEX IF NOT EXISTS queue_tokens_one_serving ON queue_tokens (day) WHERE status = 'serving';
-- The hashed network a token was taken from, to limit bulk token-taking.
ALTER TABLE queue_tokens ADD COLUMN IF NOT EXISTS ip_hash text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS queue_tokens_ip_idx ON queue_tokens (ip_hash, created_at DESC);

-- Wrong dashboard passwords per hashed network, to stop password guessing. Rows older than a day are deleted.
CREATE TABLE IF NOT EXISTS login_failures (
  ip_hash text NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_ip_idx ON login_failures (ip_hash, at DESC);

-- No longer used (replaced by the Google Form, apps-script/form-verification); kept so old rows are not lost.
-- Online document upload: one current file per student per document, reviewed by staff, pre-checked by AI.
-- status: submitted -> approved | rejected. ai_status: pending | done | failed | off. ai holds what the AI read.
CREATE TABLE IF NOT EXISTS doc_uploads (
  id           bigserial PRIMARY KEY,
  uid          text NOT NULL,
  doc          text NOT NULL,
  blob_path    text NOT NULL,
  content_type text NOT NULL,
  size         int  NOT NULL,
  attempts     int  NOT NULL DEFAULT 1,
  status       text NOT NULL DEFAULT 'submitted',
  reason       text NOT NULL DEFAULT '',
  ai_status    text NOT NULL DEFAULT 'pending',
  ai           jsonb,
  ai_flag      boolean NOT NULL DEFAULT false,
  uploaded_at  timestamptz NOT NULL DEFAULT now(),
  reviewed_at  timestamptz,
  reviewed_by  text NOT NULL DEFAULT '',
  UNIQUE (uid, doc)
);
CREATE INDEX IF NOT EXISTS doc_uploads_status_idx ON doc_uploads (status, uploaded_at);

-- The mobile number a student first uploaded with; later uploads for that UID must use the same number.
CREATE TABLE IF NOT EXISTS upload_contacts (
  uid        text PRIMARY KEY,
  phone      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ID cards: a copy of the "Student ID Card Data 2026" Sheet (one tab per programme), replaced whole on every sync
-- from apps-script/id-cards. A UID may appear in two tabs, so a card is one (programme, uid) row.
CREATE TABLE IF NOT EXISTS id_cards (
  programme text NOT NULL,
  uid       text NOT NULL,
  name      text NOT NULL DEFAULT '',
  printing  text NOT NULL DEFAULT '',
  delivered text NOT NULL DEFAULT '',
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (programme, uid)
);

-- Who may sign in to the dashboard with Google. Turned off (active = false) rather than deleted, so their work keeps a name.
CREATE TABLE IF NOT EXISTS staff (
  email      text PRIMARY KEY,
  name       text NOT NULL,
  role       text NOT NULL DEFAULT 'staff' CHECK (role IN ('staff', 'admin')),
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- What each signed-in person did here. subject is a UID, request number or token, never a student's name.
CREATE TABLE IF NOT EXISTS staff_actions (
  id      bigserial PRIMARY KEY,
  email   text NOT NULL,
  module  text NOT NULL,
  subject text NOT NULL,
  detail  text NOT NULL DEFAULT '',
  outcome text NOT NULL DEFAULT '',
  at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_actions_email_idx ON staff_actions (email, at DESC);
