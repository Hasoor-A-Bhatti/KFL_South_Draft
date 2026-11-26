# KCL Draft Day 2026–27 — Live

The Khuddam Cricket League player-draft dashboard (6 teams, 116 draft players + 24 retained), with a live **spectator view** so people at home see exactly what the venue projector shows, including SOLD, UNSOLD, PRICE MATCH and pick-order animations.

It is the KFL South football draft converted to cricket: same layout, controls, projector scenes, backups and live broadcast.

| URL | Who | What |
|---|---|---|
| `https://<your-site>.vercel.app/` | Everyone | Spectator view (read-only, follows the projector) |
| `https://<your-site>.vercel.app/organiser` | Organiser laptop only | The original draft console + a **Go live** button |

The draft dashboard (`source/KCL_Draft_2026-27.html`) is a single self-contained HTML file that works fully offline, with autosave, undo, backups and exports. A small add-on watches the draft and sends a compact copy of it to spectators.

## Cricket draft rules built in
| Rule (from the KCL Draft Day slides / Player Rankings) | How the dashboard handles it |
|---|---|
| 6 teams, 100M budget each, 1M base price | Budgets, desks and projector scenes are sized for 6 teams (600M league total). |
| 4 retained players per team (24 total) | Pre-loaded on their teams as **RETAINED** (0M, count towards the squad, not in the auction pool). |
| Categories Platinum → Bronze, Open, New player | Coloured category badge, rankings rank and the slide stats (points, matches, runs, SR, average, overs, wickets) on the operator card and projector; role / age / region for Open and new players. |
| One **price match** per captain, used straight after bidding ends on one of their released players | Players carry their previous team. The desk shows a purple **↺ CAN MATCH** box, and the *Confirm signing* dialog offers "↺ ⟨team⟩ match" at the winning price. One per team, enforced, undoable, shown on the projector. |
| Squads of 20–24 | Team cards show `n / 24` and "needs n more" under 20; no team can go past 24. |
| After budgets run out: picks in turns, odd rounds random, even rounds reversed | **2 · Snake picks** draws a random order, reverses it each even round, re-draws each odd round, skips full squads, and pre-selects the team on the clock. Re-draw / skip / show-order buttons; the order is revealed on the projector. |

## Updating the roster
The dashboard is assembled from readable sources in `kcl/`:
```
kcl/engine.html            dashboard code (HTML/CSS/JS template)
kcl/players.json           teams, captains, 140 players (stats, category, previous team, retained)
kcl/assets/photos/p001.webp   player photos, named by player id (cropped from the draft slides)
kcl/assets/crests/         team crests + KCL logo (background removed)
```
Edit those, then `npm run assemble` (also runs automatically on `npm run build`/Vercel) to regenerate `source/KCL_Draft_2026-27.html`. You can also open that file directly in Chrome/Edge for a fully offline draft. If the internet drops, the draft carries on, and broadcasting resumes by itself when the connection returns.

```
Organiser laptop ──POST /api/publish (organiser key)──▶ Vercel function ──▶ Supabase (kfl_live table)
                                                                               │ Realtime
Spectators ◀───────────────────────────────────────────────────────────────────┘
           ◀── /api/state (Vercel CDN, 1-second cache) — backup feed if Realtime is unavailable
```

---

## Setup (about 15 minutes)

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com) (or open your existing one. Free projects pause when idle, so open it today to wake it).
2. **SQL Editor → New query**, paste the contents of [`supabase/setup.sql`](supabase/setup.sql), click **Run**.
3. **Project Settings → API / API Keys** and copy:
   - Project URL → `SUPABASE_URL`
   - `anon` *or* `publishable` key → `SUPABASE_ANON_KEY`
   - `service_role` *or* `secret` key → `SUPABASE_SERVICE_ROLE_KEY` (**secret**, never share it)

### 2. Local check (recommended)
```bash
npm install
cp .env.example .env.local     # fill in the 4 values
npm run check                  # tests database, permissions and Realtime end to end
npm run dev                    # http://localhost:3000 and http://localhost:3000/organiser
```
`npm run check` must end with **All checks passed**. `npm run dev` works without Supabase keys too (in-memory test mode, organiser key `test`), which is handy for a rehearsal.

### 3. GitHub
```bash
git remote add origin https://github.com/<you>/kfl-south-draft.git
git push -u origin main
```
Use a **private** repository. `.env.local` is git-ignored, so keys are never committed.

### 4. Vercel
1. **Add New → Project**, import the GitHub repo. Framework preset: **Other** (`vercel.json` sets everything else).
2. Before clicking Deploy, open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | `https://xxxx.supabase.co` |
   | `SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
   | `ORGANISER_PUBLISH_KEY` | your organiser password (10+ characters) |

3. **Deploy.** If you add or change variables later, go to **Deployments → ⋯ → Redeploy**, because variables only apply to new deployments.

### 5. Go live
1. On the organiser laptop open `https://<your-site>.vercel.app/organiser`.
2. Bottom-right panel → **Go live** → enter `ORGANISER_PUBLISH_KEY`. It turns green: **● LIVE TO SPECTATORS**.
3. Open `https://<your-site>.vercel.app/` on your phone to confirm, then share that link.
4. Run the draft exactly as normal, including opening the projector window with **Open audience screen**.

The key is remembered on that laptop; after a page reload broadcasting resumes automatically.

---

## On the night

- **Fresh start:** the KCL edition uses its own browser storage keys, so it never loads an old football autosave. *Official roster* reloads the 140 KCL players.
- **Use one organiser tab on one laptop.** Two broadcasting tabs would fight over what spectators see.
- **First visit to `/organiser` starts a fresh draft**, because it is a different web address from the old local file, so it has its own browser storage. If you prepared anything in the local file (photo crops, team edits), export a JSON backup there and import it in `/organiser` (⋯ More → ↑ Restore a saved backup). Or use **Official slides** for a clean start.
- **Internet drops:** the panel shows *RECONNECTING*; keep drafting. Spectators see the last update and catch up automatically.
- **Backup plan:** **Save updated dashboard** downloads a self-contained HTML copy that still works offline and can still broadcast to your Vercel site.
- **Panel ⋯ menu:** resend everything, change the key, or forget the key on this laptop.

## What spectators see
- The same scene as the projector: live auction, budgets, squads, top signings, statistics, intermission, with SOLD / UNSOLD / FREE PICK / NEW RECORD / SALE REVERSED animations and bid pulses.
- **👥 Squads button:** a panel any spectator can open at any time without affecting anyone else. It shows all 6 teams (players out of 24, budget left), and each team's squad (retained players first, then signings in order) with photo, category, role and the price paid, **RETAINED** or **ROUND 2 PICK**, and a ↺ for price matches. It updates live while open and tags the latest signing.
- The view scales to any screen; phones get a "rotate for a bigger view" hint in portrait.
- Organiser controls, keyboard shortcuts and data editing are not available on the spectator page.
- **Limitations:**
  - The random-draw spinner isn't shown; the new player simply appears.
  - Photos **uploaded on the night** show the KFL logo for spectators. Built-in photos and photo framing do sync.

## Capacity and cost
- Updates are compact (around 5–15 KB) and only sent when something changes.
- Supabase's free plan allows **200 simultaneous Realtime connections**. Beyond that, extra viewers automatically use the backup feed, which Vercel's CDN serves at about one database read per second however many people are watching. Upgrade Supabase if you expect a much larger audience.
- Vercel Hobby is for non-commercial use.

## Privacy
The roster includes players under 18 (some new registrations are 16–17). Every page sends `noindex`, and `robots.txt` blocks search engines, but anyone with the link can view it. Share the link within the community only, and make sure you have consent to show players' names and photos online.

## Project layout
```
kcl/           KCL dashboard sources: engine template, players.json, photos, crests
source/        KCL_Draft_2026-27.html (assembled, used by the build) + the archived KFL football files
live/          publisher.js (organiser add-on), spectator-boot.js + spectator.js (viewer)
api/           Vercel functions: publish.js (organiser → database), state.js (backup feed)
scripts/       assemble-kcl.mjs (builds the KCL HTML), build.mjs (generates public/), dev-server.mjs, check-config.mjs
supabase/      setup.sql
public/        Build output (generated, git-ignored)
```
To update the player list or dashboard, edit `kcl/` and push; Vercel re-assembles and rebuilds automatically.

**Spectator event id:** the live feed now defaults to `kcl-2026-27`, so it never shows the football draft's last state. If you set `KFL_EVENT_ID` in Vercel for the football draft, remove it (or set it to `kcl-2026-27`) and redeploy.
