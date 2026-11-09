# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```


# Running and testing locally

## One-time setup

```bash
npm install && (cd server && npm install)
cp server/.env.example server/.env        # defaults work as-is for local dev
docker compose up -d postgres redis       # postgres on 5433, redis on 6379
cd server && npx prisma migrate dev && cd ..
cd server && npm run seed && cd ..        # optional: dev users + a seeded tree
npx playwright install chromium           # first e2e run only
```

## Run the app

```bash
cd server && npm run dev   # API + Yjs websocket on :4000
npm run dev                # vite on :5173 (repo root, second terminal); proxies /api and /yjs
```

Open <http://localhost:5173> and use a `Dev sign-in (…)` button — no OTP needed.

### Sign-in methods, email and the purge

These live in `server/.env`; `server/.env.example` explains each one.

| Setting | What it does |
| --- | --- |
| `AUTH_METHODS` | `phone`, `email`, or `phone,email`. Unset means phone only. The sign-in screen shows only what is on, and a method that is off answers 404. |
| `SMTP_URL`, `MAIL_FROM` | Where email goes. Leave both unset locally: every email is printed to the server log, links included. Required in production with email on. |
| `CONFIRM_GRACE_DAYS` | Days a new email account has to confirm its address (30). |
| `PURGE_MODE` | `on` (default), `dry-run` or `off`. On deletes unconfirmed email accounts past their confirm-by date, **with every tree they own**, and sends each a reminder the week before. Deploy with `dry-run` first and read its log. |
| `PURGE_INTERVAL_MS` | How often the purge runs (an hour). |

To try email sign-in locally, set `AUTH_METHODS="phone,email"`, create an
account, and open the confirmation link the server prints.

## Run the tests

| What | Command | Needs the stack? |
| --- | --- | --- |
| Frontend unit tests | `npm test` | no |
| Type check (tests) | `npm run test:types` | no |
| Lint | `npm run lint` | no |
| Server unit tests | `cd server && npm test` | no |
| Sign-in integration | `cd server && npm run test:auth` | postgres and redis; starts its own servers on 4020-4029 |
| Playwright e2e | `npm run test:e2e` (`npm run test:e2e:ui` for the UI runner) | only 1 spec, see below |
| Collab integration | `cd server && npm run test:collab` | yes: server on :4000, postgres |
| Multi-instance collab | `cd server && npm run test:collab-cluster` | yes: see the file header |

Run one spec with `npx playwright test e2e/delete.spec.ts`. Playwright starts
`npm run dev` itself, or reuses a vite already on :5173. Failure reports land in
`playwright-report/` (`npx playwright show-report`).

### Which e2e specs touch the server

Almost none. Most specs mount the real editor over a stubbed session through
`e2e/fixtures/editorHarness.tsx` (`editor-harness.html`), and `auth`,
`dashboard-delete` and `rename` mock every API call. Only
`e2e/canvas-sync.spec.ts` hits the real API on :4000. It lives in Playwright's
`stack` project, so `npx playwright test --project=chromium --project=mobile`
runs everything that needs nothing but vite, and `--project=stack` runs the rest.

**The local database may hold real family trees.** Any spec that reaches the
server must create its own tree (`POST /api/auth/dev-login`, then
`POST /api/trees`), delete only what it created, and never open an existing
tree from the dashboard. `canvas-sync.spec.ts` is the model to copy. Prefer the
harness whenever the behaviour doesn't need the server. See `CLAUDE.md`.

### On GitHub

[`.github/workflows/test.yml`](.github/workflows/test.yml) runs on every push to
any branch, except pushes that only change Markdown or `docs/`. Each job reports
on its own:

| Job | Runs |
| --- | --- |
| Frontend | lint, type check, unit tests, build, and the test-user leak check below |
| Server | unit tests, build |
| Playwright | the `chromium` and `mobile` projects |
| Integration | both collab suites and the `stack` project, against Postgres and Redis containers that only exist for that job |

Playwright's HTML report is attached to the run as an artifact for 7 days, along
with the server log from the Integration job.

### Trying real-time collaboration by hand

Run both dev servers, then sign in as a different dev user in each of two
browser profiles (or normal + incognito). See the next section.

# Local test data

All local test users and their seed trees are defined in one place:
[`test-users.json`](test-users.json) at the repo root. Nothing is hardcoded
elsewhere — the DEV-only login buttons, the `POST /api/auth/dev-login` route
and the seed script all read that file, so editing a phone number or adding a
third user there is enough.

Load the database:

```bash
docker compose up -d postgres redis   # if they aren't already running
cd server && npm run seed
```

The seed is idempotent, and re-running it resets each seeded tree back to the
fixture (including its WAL and persisted Yjs state), so it doubles as "undo
whatever I just did to the test data". Rows outside the fixture are untouched.

Each test user also gets the `email` and `password` from the fixture as a
confirmed email sign-in, so with `AUTH_METHODS="phone,email"` in `server/.env`
you can sign in either way. Re-seeding resets the password and lifts any
wrong-password pause. The pair is optional per user, and the password has to
pass the sign-up rules (12+ characters, not a common one).

To test collaboration, run `npm run dev` in both `server/` and the repo root,
then open the login screen in two browser profiles (or one normal and one
incognito window — they need separate cookie jars) and click a different
`Dev sign-in (…)` button in each. Both seeded users are members of the same
tree, with different roles, so opening it in both windows exercises the live
Yjs sync.

## Why this can't leak into production

Three independent guards, because the first one is the easiest to get wrong:

1. `POST /api/auth/dev-login` 404s when `NODE_ENV=production`.
2. The fixture file lives at the repo root and is **not** copied into the
   server image, so even with `NODE_ENV` set wrong the route finds no test
   users and 404s rather than minting a session. Worth knowing:
   `docker-compose.yml`'s `prod` profile sets `NODE_ENV=development` (so
   cookies aren't `secure` over plain-HTTP localhost), which means that stack
   leans on this guard rather than the first one.
3. The login buttons are behind `import.meta.env.DEV`, and
   `src/auth/testUsers.ts` folds its export to `[]` outside DEV so the bundler
   drops the fixture entirely. Verify with:

   ```bash
   npm run build && grep -c 15550000000 dist/assets/*.js   # expect 0
   ```

# Things that are Broken

- [ ] +Add validation logic for child
- [ ] +Autosave? Batching?
- [ ] Multi collaboration / Websockets
- [ ] Playwrite tests
  - Login
  - Multi User on same tree
  - Edit tree
  - Review npm run test:e2e, test:e2e:ui 
- [ ] Special edges for different relationships
- [ ] tree traversal algorithms for MRCA