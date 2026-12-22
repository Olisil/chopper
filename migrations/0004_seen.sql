-- When each person last used Chopper (the web app or Claude through the MCP connection), for the people admin.
CREATE TABLE IF NOT EXISTS seen (user_id TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL, via TEXT NOT NULL DEFAULT 'web', last_web INTEGER, last_mcp INTEGER);
