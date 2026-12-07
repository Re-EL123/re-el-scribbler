-- Book publication metadata
ALTER TABLE projects ADD COLUMN IF NOT EXISTS publisher TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS edition TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS publication_year INTEGER;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS isbn TEXT;
