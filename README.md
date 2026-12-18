# Chopper

Plan a kitchen in the browser, as a page on nassau.se (`/chopper`). Draw the room, place
cabinets, appliances and furniture from a catalogue, and get checks as you go: collisions, free
space in front of cabinets, landing space by the hob and sink, the work triangle, windows,
radiators and passages. The 3D view renders the kitchen photoreal in the browser with a path
tracer (three.js and three-gpu-pathtracer), no plugin.

- **Rum** (room): start from a template, drag walls, type wall lengths, split a wall to make a
  recess, and put windows, doors and openings in the walls. Rooms are orthogonal.
- **Plan**: the catalogue on the left, properties and checks on the right. Cabinets snap to walls
  and to each other; hobs and sinks snap into a cabinet.
- **3D**: cameras worked out from the room (overview, through each opening, from the window,
  from the corner), daylight, overcast and evening light, and path-traced rendering.
- A kitchen holds one room and any number of variants to compare.

The UI is Swedish for now.

## Saving and sharing

Not signed in, kitchens are kept in the browser (`localStorage`). Signed in with the Nassau
account (the same Clerk instance as Probe, `clerk.nassau.se`), they are kept in the app's SQLite
database and can be shared with a link: anyone with the link can look and save their own copy.
**Export** and **Import** move a kitchen as a `.chopper.json` file.

A room can also be a ready-made drawing (`room.raw` in the file: wall polygons, windows,
openings, areas). Such rooms are shown as they are and can't be reshaped in the room editor.
Personal kitchens are never part of this repository; `*.chopper.json` is ignored by git.

## Run locally

    npm install
    npm run dev        # http://localhost:5173, API on an in-memory store
    npm test           # API, token check and room geometry
    npm run typecheck

Node 22+. Sign-in only works on nassau.se (Clerk production keys); elsewhere the app keeps
everything in the browser.

## Deploy (Webflow Cloud)

Same setup as the other Nassau apps: plain Vite + React, `webflow.json` pins `vite`, and
`src/worker.ts` answers `/chopper/api/*`. Don't set `base` in `vite.config.ts`.

1. nassau.se site settings > Webflow Cloud > create a project from `Olisil/Chopper`, mount path
   `/chopper`.
2. `wrangler.json` declares the SQLite database (binding `DB`); `migrations/` runs on deploy.
3. Publish the site. Every push to the branch redeploys.
4. Check `/chopper/api/health`: it should answer `{"ok":true,"db":true}`.

No secrets are needed: the worker checks Clerk session tokens against the instance's public keys
(`https://clerk.nassau.se/.well-known/jwks.json`).

## API

| Method | Path | |
| --- | --- | --- |
| GET | `api/projects` | the signed-in user's kitchens |
| POST | `api/projects` | `{name, doc}` → `{id}` |
| GET / PUT / DELETE | `api/projects/:id` | owner only |
| POST / DELETE | `api/projects/:id/share` | make or stop a share link |
| GET | `api/shared/:token` | a shared kitchen, no sign-in |

Max 200 kitchens per account and 1 MB per kitchen.
