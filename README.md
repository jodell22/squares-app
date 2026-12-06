# Scoring Plays

Live board: [squares.sixthgearsports.com](https://squares.sixthgearsports.com)

A squares pool for one NFL or college game. The board is 10×10, home across the top and away down the side, but the headers are **kinds of score** rather than the digits 0–9.

At the end of the first quarter, halftime, the third quarter, and the final (overtime included), each team is sitting on its **latest** kind of score. The square where those two headers meet wins that period. A team that has not scored yet is on None. A kicked extra point never moves a team. A successful two-point play does.

Players open a share link, put a name on a square, and watch the board. The host locks the grid, draws the headers at random, and marks payments by hand. There is no payment processor.

## Bucket rationale

The default set was tuned on every final NFL game ESPN published for the **2024 and 2025 regular seasons and playoffs: 572 games, 2,288 quarter-ends**. What matters is not how often a play happens, but how often it is a team’s *latest* score when a quarter ends.

| Latest score, before bucketing | Share of team-quarters |
| --- | --- |
| Field goal | 38.1% |
| Passing touchdown | 28.5% |
| Rushing touchdown | 17.9% |
| No score yet | 10.8% |
| Defense, special teams, safety, or a made two-point play | 4.6% |

The familiar scoring-plays cuts (three field-goal bands, two rush bands, three pass bands, and a pure D/ST column) leave that last header at **4.6%**. Fourteen of the 100 squares then win under 0.5% of the time. Yardage tweaks inside that same shape barely move it, because the rare events are rare no matter where you cut a field goal.

The default board spends the ten headers like this:

| Header | What counts | How often it is a team’s latest score |
| --- | --- | --- |
| None | No score yet | 10.8% |
| FG <30 | Field goal, 29 yards or fewer | 9.0% |
| FG 30–37 | Field goal, 30–37 | 9.0% |
| FG 38–47 | Field goal, 38–47 | 10.3% |
| FG 48+ | Field goal, 48+ | 9.8% |
| Rush TD 1–3 | Rushing touchdown, 3 yards or fewer | 9.0% |
| Rush TD 4+ | Rushing touchdown, 4+ | 8.9% |
| Pass TD 1–8 | Passing touchdown, 8 yards or fewer | 11.5% |
| Pass TD 9–24 | Passing touchdown, 9–24 | 10.2% |
| Pass 25+ / D/ST | Passing touchdown of 25+, or any defensive/special-teams score, safety, or made two-point play | 11.4% |

On the same 2,288 quarter-ends the hottest square (None × None) wins **2.27%** of the time and the coldest wins **0.52%**. None of the 100 squares are under 0.5%. The classic cuts, measured the same way, bottom out at **0.17%** with 14 squares under 0.5%.

A host can switch a board to the classic cuts (FG <33, FG 33–44, FG 45+, Rush 1–3, Rush 4+, Pass 1–6, Pass 7–18, Pass 19+, D/ST or 2-pt) or edit the yard lines before the draw. Yards that match no band fall through to the special header. The numbers above are NFL only; college boards can use the same set, but they were not part of the count.

Worked example, Super Bowl LIX (Chiefs at Eagles, 9 Feb 2025), with the tuned headers:

| Period | Away (KC) | Home (PHI) | Score |
| --- | --- | --- | --- |
| Q1 | None | Rush 1–3 (Hurts 1-yard rush) | 0–7 |
| Q2 | None | Pass 9–24 (Brown 12-yard pass) | 0–24 |
| Q3 | Pass 9–24 (Worthy 24-yard pass, two-point failed) | Pass 25+ / D/ST (Smith 46-yard pass) | 6–34 |
| Final | Pass 25+ / D/ST (Worthy 50-yard pass and a made two-point play) | FG 48+ (Elliott 50-yard field goal) | 22–40 |

A failed two-point try leaves the touchdown in place. A made one replaces it.

## Local setup

You need Node 22 and Postgres.

```bash
cp .env.example .env.local
# edit DATABASE_URL, AUTH_SECRET, and the host password

npm install
npm run db:migrate
npm test
npm run dev
```

The app listens on [http://127.0.0.1:4317](http://127.0.0.1:4317).

If `HOST_EMAIL` and `HOST_PASSWORD` are set, that account is created the first time the login page loads. Otherwise the first visitor to `/login` creates the only host account. After that, registration stays closed. Players never log in.

`npm test` runs the classifier and the full-game replays. `npm run test:db` replays Super Bowl LIX through Postgres and checks the named squares. Point `DATABASE_URL` at an empty database for that command; the npm script uses `squares_test` on localhost.

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Use a pooled URL on Vercel. |
| `AUTH_SECRET` | Signs the host session cookie. Use a long random string. |
| `NEXT_PUBLIC_APP_URL` | Public origin, no trailing slash. Share links are built from this. Example: `https://squares.sixthgearsports.com`. |
| `NEXT_PUBLIC_APP_DOMAIN` | Hostname only, such as `squares.sixthgearsports.com`. Shown in the UI. If `NEXT_PUBLIC_APP_URL` is unset, links use `https://` plus this host. |
| `HOST_EMAIL` / `HOST_EMAILS` | Optional super-admins who can see and manage every board. Any other signed-in Google user can still create and manage their own boards. |
| `HOST_NAME` / `HOST_PASSWORD` | Optional. `HOST_PASSWORD` turns on the email fallback and creates that host on first visit. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth. Also accepted as `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`. |
| `AUTH_TRUST_HOST` | Set to `true` on Vercel so preview URLs and the custom domain both work. |
| `GAME_DATA_PROVIDER` | `espn` today. The interface is `GameDataProvider` in `src/lib/providers/types.ts`. |

Without Google credentials, local dev still shows **Sign in with Google**. That button signs you in as the bootstrap host and does not call Google. It is disabled in production until the client id and secret are set. Email and password stay under “Use email instead.”

## Sign in with Google

Auth.js (NextAuth) handles the OAuth dance. Any signed-in Google user can create boards and only sees the ones they own. `HOST_EMAIL` and `HOST_EMAILS` are optional super-admins who can see every board. Players never need an account: the share link is enough to claim a square by name. Signing in on that page only fills in their Google name.

Someone who isn’t signed in and opens `/host` is sent to `/login?callbackUrl=` with the page they wanted. Opening another person’s board shows a message instead of bouncing them home.

`drizzle/0002_board_ownership.sql` records that `grids.host_id` is the owner. On the first run it assigns existing boards to the `HOST_EMAIL` user when that account exists. Later runs leave boards that were already settled, including ones created after the migration.

### Google Cloud setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → OAuth consent screen. Choose External (or Internal if this is a Workspace just for your group). App name: Scoring Plays. Support email: yours. Scopes: `openid`, `email`, `profile` (the defaults Auth.js requests). Add Mitch and James as test users while the app is in testing, or publish it when you want any Google account to sign in.
2. APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.
3. Authorized JavaScript origins:

   - `https://squares.sixthgearsports.com`
   - `http://127.0.0.1:4317`
   - `http://localhost:4317`
   - `https://<your-vercel-project>.vercel.app` (the project’s stable Vercel domain)

4. Authorized redirect URIs. Google does not allow a wildcard, so each host is exact:

   - `https://squares.sixthgearsports.com/api/auth/callback/google`
   - `http://127.0.0.1:4317/api/auth/callback/google`
   - `http://localhost:4317/api/auth/callback/google`
   - `https://<your-vercel-project>.vercel.app/api/auth/callback/google`
   - The preview you actually open. Copy it from the Vercel deployment and add `https://<that-host>/api/auth/callback/google`. A branch alias such as `https://<project>-git-<branch>-<team>.vercel.app/api/auth/callback/google` stays stable. The one-off `https://<project>-<hash>.vercel.app` URL changes every deploy, so only add it if you need that specific preview.

5. Copy the client id and secret into Vercel (Production and Preview) and into `.env.local`:

   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `AUTH_SECRET` (a long random string; also signs the session)
   - `AUTH_TRUST_HOST=true`
   - `HOST_EMAIL` set to Mitch’s Google address so that login is the host

Redeploy after changing `GOOGLE_*` or `AUTH_*`. Preview deployments only accept Google sign-in once that preview’s redirect URI is on the OAuth client.

Payouts are calculated from squares the host has marked paid, times the price, times that quarter’s percent. The board also shows what the final would pay if all 100 squares were paid.

## Deploy on Vercel with Postgres

The app is a Next.js server that talks to Postgres. SQLite will not persist on Vercel’s filesystem, so production uses a hosted Postgres database (Neon and Supabase both have a free tier that is enough for one pool).

1. Create a Postgres database and copy its **pooled** connection string.
2. Push this repo to GitHub and import it in Vercel. Framework preset: Next.js. Root directory: the repo root.
3. Set the environment variables from the table above. For the first test host:
   - `NEXT_PUBLIC_APP_URL` = `https://squares.sixthgearsports.com`
   - `NEXT_PUBLIC_APP_DOMAIN` = `squares.sixthgearsports.com`
   - `DATABASE_URL` = the pooled Postgres URL
   - `AUTH_SECRET` = a new random string, not the local one
4. Deploy once so the project exists, then attach the domain (next section) and redeploy if you added the URL variables after the first build. `NEXT_PUBLIC_*` values are baked in at build time.
5. Apply the schema against the hosted database from your machine:

```bash
DATABASE_URL="postgresql://…pooled…" npm run db:migrate
```

There is no card charging. The host marks a square paid after the money shows up.

### Attach squares.sixthgearsports.com

In the Vercel project, open **Settings → Domains** and add `squares.sixthgearsports.com`.

At the DNS host for `sixthgearsports.com`, add a **CNAME** record:

| Type | Host / name | Value |
| --- | --- | --- |
| CNAME | `squares` | `cname.vercel-dns.com` |

Leave the existing records for `sixthgearsports.com` and `www` alone. TTL can stay at the provider’s default. After the record propagates, Vercel issues the certificate and the board is served at `https://squares.sixthgearsports.com`.

If Vercel’s domain screen shows a different CNAME target for this project, use that target instead of `cname.vercel-dns.com`.

### Moving the board to Mitch’s own domain later

1. Add the new domain in the same Vercel project (**Settings → Domains**).
2. Create the DNS record Vercel asks for. A subdomain is another CNAME to `cname.vercel-dns.com`. An apex domain (`mitchssquares.com`) is usually an A record to `76.76.21.21`.
3. Change `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_DOMAIN` to the new host.
4. Redeploy so share links use the new origin.

Old links keep working for as long as `squares.sixthgearsports.com` still points at this project. Remove that domain in Vercel when you want it to stop.

## Deploy (Vercel CLI, Hobby)

Use this from another machine with the Vercel CLI, against the existing Hobby project. The source tarball is tracked files only. It does not contain `node_modules`, `.next`, or any `.env` file.

```bash
mkdir squares-app-src
tar -xzf squares-app-src.tar.gz -C squares-app-src
cd squares-app-src
npm install
npx vercel link --yes --project squares-app --scope jamesodell22-6080s-projects
```

`vercel link` writes `.vercel/` locally. That directory is gitignored.

Set these on the linked project before the production build (Vercel → Project → Settings → Environment Variables, for Production). `npx vercel --prod` reads them from the project. It does not upload a local `.env`.

| Variable | Required at build | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Yes | `https://squares.sixthgearsports.com`. Inlined into the client bundle. |
| `NEXT_PUBLIC_APP_DOMAIN` | Yes | `squares.sixthgearsports.com`. Inlined into the client bundle. |
| `AUTH_SECRET` | Yes | NextAuth loads this while the production build imports `src/auth.ts`. Also signs the session cookie at runtime. |
| `AUTH_TRUST_HOST` | Runtime | `true`. Lets the Hobby preview host and `squares.sixthgearsports.com` both complete Google sign-in. |
| `DATABASE_URL` | Runtime | Neon **pooled** connection string. The app connects on requests, not during `next build`. |
| `GOOGLE_CLIENT_ID` | Runtime | Required for real Google sign-in. Without it, production refuses the local dev shortcut. |
| `GOOGLE_CLIENT_SECRET` | Runtime | Pair to the client id. |
| `HOST_EMAIL` | Runtime | Mitch’s Google address. That account is the host. |
| `HOST_PASSWORD` | No | Only if you still want the email fallback. |
| `GAME_DATA_PROVIDER` | No | Defaults to `espn`. |

Changing either `NEXT_PUBLIC_*` variable or `AUTH_SECRET` requires another production deploy. A runtime-only change is not enough, because those three are read at build time.

Apply the schema to Neon from the unpacked tree, using the same pooled URL stored as `DATABASE_URL` on Vercel:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require" npm run db:migrate
```

That runs `node scripts/migrate.mjs`, which applies `drizzle/0000_init.sql` through `drizzle/0005_drop_player_phone.sql`. Re-running it is safe. `0003_live_board.sql` adds team colors, the per-player cap, pay handles, and the payment tables. `0004_players.sql` adds board players, hashed PINs, session tokens, and links existing name-only squares to players who have no PIN yet. `0005_drop_player_phone.sql` removes the phone column if an earlier copy of 0004 created it. These files are plain SQL and safe to run on Neon’s HTTPS API. If `HOST_EMAIL` is set and that user exists, the first ownership migration assigns pre-existing boards to them.

Then deploy:

```bash
npx vercel --prod --yes
```

## How a live game is scored

`src/lib/providers/espn.ts` reads ESPN’s public scoreboard and summary JSON. Swap the object returned by `getGameDataProvider()` to use a different feed; the rest of the app only sees `ProviderGame`.

Scoring plays are classified from the play type and the yardage in the play text. Safeties, returns, blocked kicks, and defensive two-point returns land on the special header even when the sentence mentions a yard line. Each board stores its own ten buckets, so a later change to the default does not rewrite a board that has already been drawn.

While a game is in progress the board polls about every 10 seconds and refreshes itself. No reload. The score, quarter, and clock sit above the grid. The square that is winning *right now* — each team’s latest kind of score — is the green square marked NOW. Gold tags (Q1, Q2, Q3, Final) are quarters that have already ended, and they stay put when a new score moves the green square. The fourth trophy is the **final**, including overtime, and it appears only after the game is over. The green highlight comes off at the final whistle.

## Tests

Classifier cases are real play texts from the 2024 and 2025 seasons (field-goal and touchdown boundaries, a failed two-point try, a made two-point play, a safety, returns, an offensive fumble in the end zone).

Two full games are replayed from saved ESPN scoring plays:

- Super Bowl LIX, Chiefs at Eagles (`tests/fixtures/401671889.json`)
- Ravens at Bengals, 6 Oct 2024, which goes to overtime (`tests/fixtures/401671626.json`). Regulation would leave Baltimore on FG 48+; the overtime 24-yard field goal moves the final to FG <30.

`npm run test:db` loads the Super Bowl into Postgres, draws a fixed set of headers, and checks that the four trophies land on the right named squares.
