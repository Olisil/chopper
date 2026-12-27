-- Small pictures of each kitchen variant (JPEG, base64), for the VR menu and lists. Made by the app from the 3D view.
CREATE TABLE IF NOT EXISTS thumbs (project TEXT NOT NULL, variant TEXT NOT NULL, jpeg TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (project, variant));
