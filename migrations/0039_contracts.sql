-- Contracts and agreements (src/contracts.js; Nova Phone's Contracts tile, beside the Invoicer):
-- a contract is written from one of the studio's templates (src/contracts-templates.js), changed
-- by hand or by asking Agent ("change the payment terms to 60 days"), kept as a Google Doc if the
-- studio's Google is connected, and signed:
--
--   Nova         each signer gets an email with their own link (/contract/<token>): they read it,
--                type their name, draw their signature and tick "I agree", or decline
--   Dropbox Sign the same contract sent through Dropbox Sign (DROPBOX_SIGN_API_KEY), its events
--                coming back to /contracts/webhook/dropbox-sign (checked with the key's HMAC)
--
-- Status: draft → sent → signature due (past its due date, or reminded) → completed (everyone
-- signed), or cancelled (someone declined, the studio cancelled, or the provider voided it).
-- Changing a sent contract means taking it back to draft first: its signatures are cleared.
--
-- contracts             one row per contract: its words (fields, clauses, pricing as JSON), its status,
--                       its Google Doc, and its provider's request id
-- contract_versions     every change is a version (a snapshot), so any earlier one can come back
-- contract_signatories  who signs, their own link's secret, and how they signed (name typed, the
--                       signature drawn, when, from where, and a hash of the words they saw)
-- contract_events       what happened, for its history; a provider's event id is kept once only,
--                       so a webhook sent twice does nothing the second time
--
-- Times are UTC (ISO 8601); due dates are UK days (YYYY-MM-DD).
--
-- This only adds new tables (and their indexes). Nothing already saved changes.

CREATE TABLE contracts (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  number               TEXT NOT NULL UNIQUE,              -- "NC-0001"
  title                TEXT NOT NULL,
  template             TEXT NOT NULL,                     -- a template's id (src/contracts-templates.js)
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'signature_due', 'completed', 'cancelled')),
  client_id            INTEGER,                           -- clients.id, if it's for a client on the list
  fields               TEXT NOT NULL DEFAULT '{}',        -- JSON: { party_b_name: "…", project: "…", … } ({{placeholders}})
  clauses              TEXT NOT NULL DEFAULT '[]',        -- JSON: [{ id, heading, body }]
  pricing              TEXT NOT NULL DEFAULT '{}',        -- JSON: { amountPence, currency, paymentTerms, depositPercent }
  version              INTEGER NOT NULL DEFAULT 1,
  due_date             TEXT,                              -- sign by (UK day)
  token                TEXT NOT NULL UNIQUE,              -- the contract's own secret: its printable copy for a provider
  google_doc_id        TEXT,
  google_doc_url       TEXT,
  provider             TEXT NOT NULL DEFAULT 'nova' CHECK (provider IN ('nova', 'dropbox_sign')),
  provider_request_id  TEXT,
  sent_at              TEXT,
  completed_at         TEXT,
  cancelled_at         TEXT,
  cancel_note          TEXT,
  created_by           TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
CREATE INDEX contracts_status ON contracts (status, updated_at);
CREATE INDEX contracts_provider ON contracts (provider_request_id);

CREATE TABLE contract_versions (
  contract_id  INTEGER NOT NULL,
  version      INTEGER NOT NULL,
  snapshot     TEXT NOT NULL,                             -- JSON: { title, fields, clauses, pricing, dueDate, signatories }
  note         TEXT,
  by           TEXT,
  at           TEXT NOT NULL,
  PRIMARY KEY (contract_id, version)
);

CREATE TABLE contract_signatories (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id            INTEGER NOT NULL,
  role                   TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client', 'studio', 'other')),
  name                   TEXT NOT NULL,
  email                  TEXT NOT NULL,                   -- lower-case
  order_no               INTEGER NOT NULL DEFAULT 1,
  status                 TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'viewed', 'signed', 'declined')),
  token                  TEXT NOT NULL UNIQUE,            -- their link's secret (32 random bytes, base64url)
  signed_at              TEXT,
  signed_name            TEXT,
  signature              TEXT,                            -- the drawn signature, a PNG data URL
  ip                     TEXT,
  user_agent             TEXT,
  signed_hash            TEXT,                            -- SHA-256 of the contract's words they signed
  decline_note           TEXT,
  provider_signature_id  TEXT
);
CREATE INDEX contract_signatories_contract ON contract_signatories (contract_id, order_no);

CREATE TABLE contract_events (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id        INTEGER NOT NULL,
  kind               TEXT NOT NULL,                       -- created | edited | agent | google | sent | viewed | signed | declined | completed | cancelled | reminded | draft | restored | provider
  detail             TEXT,                                -- JSON
  by                 TEXT,
  at                 TEXT NOT NULL,
  provider_event_id  TEXT UNIQUE
);
CREATE INDEX contract_events_contract ON contract_events (contract_id, id);
