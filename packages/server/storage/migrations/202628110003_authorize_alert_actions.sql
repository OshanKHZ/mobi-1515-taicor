CREATE SCHEMA IF NOT EXISTS access;
CREATE TABLE access.role_permissions (
    role text NOT NULL,
    permission text NOT NULL,
    PRIMARY KEY (role, permission)
);
CREATE TABLE access.subject_roles (
    subject text NOT NULL,
    role text NOT NULL CHECK (role IN ('analyst', 'reviewer')),
    PRIMARY KEY (subject, role)
);
INSERT INTO access.role_permissions VALUES
    ('analyst', 'alerts.read'), ('analyst', 'alerts.investigate'),
    ('reviewer', 'alerts.read'), ('reviewer', 'alerts.investigate'), ('reviewer', 'alerts.review');

ALTER TABLE alerts ADD COLUMN reviewed_by text;
ALTER TABLE reviews ADD COLUMN reviewed_by text;
