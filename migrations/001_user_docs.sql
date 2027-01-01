CREATE TABLE IF NOT EXISTS user_docs (
  owner text NOT NULL,
  doc_id text NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, doc_id)
);

CREATE INDEX IF NOT EXISTS user_docs_owner_idx ON user_docs (owner);
