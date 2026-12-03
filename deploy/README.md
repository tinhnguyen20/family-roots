# Deploying family-roots

`compose.prod.yml` is the whole production stack: Postgres, Redis, the API, the
web app, a Cloudflare tunnel and a daily backup. Nothing is published on the
host; the tunnel dials out and is the only way in. It has its own Postgres
volume and its own compose project name (`family-roots-prod`), so it is
separate from the dev stack in the repo root.

## First time

1. **Tunnel** (once, in the Cloudflare Zero Trust dashboard: Networks > Tunnels > Create a tunnel > Cloudflared).
   Copy the token into `TUNNEL_TOKEN` in the env file; it is a secret. Then add two public hostname routes
   for your domain, in this order (the first match wins):

   | Path | Service |
   |---|---|
   | `^/(api\|yjs)(/\|$)` | `http://server:4000` |
   | (everything else) | `http://web:5183` |

   The names are compose service names, and WebSockets pass through untouched. The dashboard creates the DNS record.
2. **Config:** copy `.env.example` anywhere (e.g. `~/family-roots.env`), `chmod 600` it, fill it in, and `export ENV=~/family-roots.env`. Every command below reads it via `--env-file`.
   `openssl rand -hex 24` for `POSTGRES_PASSWORD`, `openssl rand -base64 48`
   for `JWT_ACCESS_SECRET`. `CLIENT_ORIGIN` is the site's exact origin.
3. **Start:** `docker compose -f compose.prod.yml --env-file "$ENV" up -d --build`. The server
   runs `prisma migrate deploy` before it listens.
4. **Load existing data** (only if you are bringing a database over; do it
   before real use, since it replaces the empty one):
   ```bash
   docker compose -f compose.prod.yml --env-file "$ENV" stop server
   docker compose -f compose.prod.yml --env-file "$ENV" exec -T postgres psql -U family_roots -d postgres \
     -c 'drop database family_roots' -c 'create database family_roots'
   docker compose -f compose.prod.yml --env-file "$ENV" exec -T postgres psql -U family_roots -d family_roots -v ON_ERROR_STOP=1 < dump.sql
   docker compose -f compose.prod.yml --env-file "$ENV" start server
   ```
5. **Check:** `docker compose -f compose.prod.yml --env-file "$ENV" ps` shows `server` healthy;
   the sign-in page has no `Dev sign-in` buttons.

## Day to day

| | |
|---|---|
| Deploy a change | `git pull`, then `docker compose -f compose.prod.yml --env-file "$ENV" up -d --build` |
| Logs | `docker compose -f compose.prod.yml --env-file "$ENV" logs -f server` |
| Stop (data kept) | `docker compose -f compose.prod.yml --env-file "$ENV" down` |
| Backups | `BACKUP_DIR`, one `.sql.gz` per day, 14 kept. Restore as in step 4. |

Never pass `-v` to `down`: it deletes the Postgres volume.

## Rules

- Do not run `npm run seed` against this stack. It recreates the test accounts
  and resets their passwords.
- Keep `PURGE_MODE=dry-run` until you have read a few days of its log.
- `RETENTION_MODE` starts at `dry-run` too: each hour it logs how many history events and
  unreferenced photos it would delete. Read a few days of that before setting it to `on`. Once on,
  processed edit history older than `HISTORY_RETENTION_DAYS` (30) is deleted, and with it the
  ability to restore people deleted before then.
- Before the first switch to `on`, restore anything you still want from deletes made before this
  release. Those deletes carry no snapshot and are rebuilt by replaying history, which retention
  removes.
- `deploy/.env` and the tunnel token never go in git.
