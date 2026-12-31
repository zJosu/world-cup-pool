# Porra Mundial

This repository (`world-cup-pool`) holds **Porra Mundial**, a prediction game ("porra") for the 2026 FIFA World Cup, built for a group of friends. Participants predict every group-stage score, the final group tables, the knockout bracket, the individual awards and a best XI. The app scores everything automatically against the official results and ranks the group.

The UI is in Spanish, since the players are.

<p align="center">
  <img src="docs/demo.webp" width="720" alt="Walkthrough: pick an exact score, see the points update and climb the leaderboard" />
</p>


https://github.com/user-attachments/assets/567fd066-0a48-4063-9129-60907999873e


<p>
  <img src="docs/screenshots/mobile-clasificacion.png" width="24%" alt="Leaderboard" />
  <img src="docs/screenshots/mobile-resultados.png" width="24%" alt="Points breakdown" />
  <img src="docs/screenshots/mobile-home.png" width="24%" alt="Matchday view" />
  <img src="docs/screenshots/mobile-login.png" width="24%" alt="Login" />
</p>

![Desktop leaderboard](docs/screenshots/desktop-clasificacion.png)

> All screenshots are of the real app running locally with **fictional participants** (see [Demo mode](#demo-mode)).

## Features

- **Predictions**: exact scores for knockout matches are open on the real fixtures. The code also contains the group-stage wizard (72 scores, group tables, third-placed ranking), the knockout bracket, the awards form and the best XI pitch layout, but the group wizard is not mounted in any page and the bracket is shown as closed, so only the exact-score entry is reachable in the current build.
- **Automatic scoring**: points are computed from the official results with the rules in [`POINTS_TABLE.md`](POINTS_TABLE.md), with a per-phase breakdown for each participant.
- **Leaderboard** with exact hits, 1X2 hits and classification points.
- **Accounts**: anyone who can open the login page can create an account with an email address. The app generates the password and shows it once on screen; the address is not verified.
- **Admin area**: create participants, enter official results and awards.
- **Mobile first**: bottom navigation on phones, sidebar on desktop.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Backend | Supabase (Postgres, Auth, Row Level Security) |
| Tests | Vitest |
| Hosting | Vercel |

## Technical decisions

- **Server components and server actions instead of a REST layer.** Pages fetch data on the server and mutations are server actions, so there is no hand-written API to keep in sync with the UI, and secrets never reach the browser.
- **Two Supabase clients.** The request-scoped client uses the user's session and is subject to Row Level Security. The service-role client is only imported in server code and only for cross-user reads (leaderboard), account creation and admin operations. Admin access is gated by an `ADMIN_EMAILS` allow-list checked on the server.
- **Auth refresh in the proxy (middleware).** [`proxy.ts`](proxy.ts) refreshes the session cookie on every request and redirects anonymous users to `/login`.
- **Scoring as pure functions.** [`app/resultados/scoring.ts`](app/resultados/scoring.ts), [`app/resultados/participant-score.ts`](app/resultados/participant-score.ts) and [`app/predicciones/standings.ts`](app/predicciones/standings.ts) take plain data and return points, with no database access. That makes the rules easy to unit test and to change. Points are derived at read time instead of stored, so correcting an official result fixes every participant's score at once.
- **Higher tier wins, no stacking.** Group classification pays the highest tier reached (exact table, right top two, right bottom two) instead of adding tiers.
- **Exact knockout scores are independent of the bracket.** They are predicted on the real fixture once its teams are known, so they pay +1 whatever teams the participant had in that tie. Only the pairing bonus of the bracket needs both teams to be right.
- **Paginated reads.** Supabase caps every response at 1,000 rows no matter what `.limit()` asks for, which silently truncates the leaderboard once enough participants have submitted (14 people x 72 matches is already over the cap). [`utils/supabase/fetch-all.ts`](utils/supabase/fetch-all.ts) reads large tables page by page and is covered by tests that simulate the cap.
- **Schema as code.** The database lives in [`supabase/migrations`](supabase/migrations) so anyone can reproduce it locally.

## Getting started

Requirements: Node 20+, Docker (for the local Supabase stack).

```bash
npm install
npm run demo:db     # starts a local Supabase (Postgres, Auth...) with the schema and seed data
npm run demo:seed   # adds fictional participants with predictions
npm run demo:dev    # runs the app against the local database on http://localhost:3000
```

Sign in with `josu@example.com` / `demo1234` (or any of the 20 fictional participants, e.g. `oier@example.com`), or with `admin@example.com` for the admin area. The demo scripts export the connection variables themselves, so they never read `.env.local` and cannot reach a production database. `demo:seed` also refuses to run against any non-local URL.

### Running against your own Supabase project

Copy `.env.example` to `.env.local`, fill in your project's values, apply the migration in `supabase/migrations` and run `npm run dev`.

### Tests

```bash
npm test
```

## Demo mode

The repository ships only public tournament data (teams, fixtures, squads) in [`supabase/seed.sql`](supabase/seed.sql). The participants you see in the screenshots are fictional and generated deterministically by [`scripts/seed-demo-users.mjs`](scripts/seed-demo-users.mjs).

## Project layout

```
app/                 pages (App Router), server actions, scoring and standings logic
components/          navigation
utils/supabase/      server, browser and admin Supabase clients
supabase/            migrations and seed data
scripts/             data seeding and demo scripts
tests/               unit tests
```

## Known limitations

- The deadline for the bracket, awards and group tables is not enforced on the server. `saveBracket` and `saveClasificacion` accept changes at any time; the interface only shows the bracket as closed. Group-stage and exact knockout scores do check the kickoff time in their server actions, but the Row Level Security policies only check who owns the row, so a signed-in user calling the Supabase API directly could skip that check too.
- The seed contains 1,000 players, a snapshot taken before the row cap described above was fixed, so some squads in the demo are incomplete.
- Row Level Security policies were reconstructed from the application code and should be reviewed before using the schema in production.
- The sidebar shows the official FIFA World Cup 26 logo, which is third-party material. Replace it before using the project commercially.

## License

[MIT](LICENSE)

## Credits

Team and player data come from public sources, and player photos are hotlinked from their original hosts.
