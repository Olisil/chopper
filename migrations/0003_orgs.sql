-- Company kitchens: a kitchen belongs to a person (org NULL) or to a company in Probe (org = company id).
-- For a company kitchen, owner is the person who made it; access follows the company's roles.
ALTER TABLE projects ADD COLUMN org TEXT;
CREATE INDEX IF NOT EXISTS projects_org ON projects (org, updated DESC);
ALTER TABLE versions ADD COLUMN org TEXT;
CREATE INDEX IF NOT EXISTS versions_org ON versions (org, reason, saved DESC);
