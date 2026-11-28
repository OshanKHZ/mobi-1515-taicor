CREATE TABLE access.demo_accounts (
    username text PRIMARY KEY,
    password_hash bytea NOT NULL,
    salt bytea NOT NULL,
    failures integer NOT NULL DEFAULT 0,
    window_start timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE access.demo_sessions (
    digest bytea PRIMARY KEY,
    username text NOT NULL REFERENCES access.demo_accounts(username),
    expires_at timestamptz NOT NULL
);
