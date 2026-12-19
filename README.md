# Chopper

Plan a kitchen in the browser, as an app on nassau.se (`/chopper`) for invited people. Draw the room, place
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

## Sign-in, access and saving

Chopper is closed: you sign in with the Nassau account (the same Clerk sign-in as Probe, with Google
or an email code), and only people with access to Chopper get in. **Probe is the hub**: it keeps who
has access (`service_access` in Probe's database) and runs the invitations. Chopper asks
`https://probe.nassau.se/app/api/services` with the person's sign-in token, from the browser to decide
what to show and from the worker before every save (`src/server/access.ts`, cached for a minute).

- The service owner in Probe is always an admin. Admins see **Personer** in the header: invite by email
  (member or admin), change roles, remove people. People who already have a Probe account get access
  at once; others get it the first time they sign in with the invited address.
- People with Chopper get a Chopper card on Probe's start page and in the service switcher (the
  "waffle"), next to Probe and Viztus Studio. Chopper's header has the same switcher.
- Kitchens are kept in the account (the app's SQLite database). **Dela** makes a link that anyone
  with access to Chopper can open and save as their own copy. **Export** and **Import** (in the
  kitchen menu) move a kitchen as a `.chopper.json` file.

A room can also be a ready-made drawing (`room.raw` in the file: wall polygons, windows,
openings, areas). Such rooms are shown as they are and can't be reshaped in the room editor.
Personal kitchens are never part of this repository; `*.chopper.json` is ignored by git.

## Run locally

    npm install
    npm run dev        # http://localhost:5173: a pretend admin, API on an in-memory store
    npm test           # API, token check and room geometry
    npm run typecheck

Node 22+. Sign-in only works on nassau.se (Clerk production keys). On localhost the app skips
sign-in and Probe and pretends you are an admin.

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
| GET | `api/shared/:token` | a shared kitchen, for anyone with access |

Max 200 kitchens per account and 1 MB per kitchen.
