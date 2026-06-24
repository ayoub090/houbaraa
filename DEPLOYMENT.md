# HOUBARA SANCTUARY ERP · LIMS — AIR-GAPPED DEPLOYMENT RUNBOOK

```
████ HOUBARA SANCTUARY · OBSIDIAN HUD TERMINAL ████
TARGET   : isolated LAN node (no internet, no external auth/CDN/fonts)
STACK    : Next.js 14 standalone · Node 20 · PostgreSQL 17 · Prisma 5
AUDIENCE : Sanctuary IT systems manager
```

> **Operating principle.** Nothing in this stack reaches the public internet at
> runtime. Every dependency, font, and migration is carried onto the node as a
> file. If a step appears to require a download, you are on the wrong machine —
> do it on the **staging** box and copy the artifact across.

---

## 0 · PREREQUISITES & TRANSFER MANIFEST

Prepare these on an **online staging machine**, then move them to the node via
USB / internal artifact share. Nothing below is fetched on the node itself.

| Artifact | What it is | How to obtain (staging) |
|---|---|---|
| `node-v20.x-linux-x64.tar.xz` | User-space Node runtime | nodejs.org dist tarball |
| `postgresql-17` | DB engine | distro package or EDB binaries |
| `houbara-build.tar.gz` | The built app (see §3) | produced by `npm run build` |
| `JetBrainsMono-*.woff2`, `NotoNaskhArabic-*.woff2` | Bundled fonts | placed in `public/fonts/` before build |
| `.env.production` | Local secrets (see §2) | authored by you, never committed |

**Checksum everything before transfer:**

```bash
sha256sum node-v20.*.tar.xz houbara-build.tar.gz > MANIFEST.sha256
# on the node, after copy:
sha256sum -c MANIFEST.sha256
```

**Confirm the node is actually isolated:**

```bash
# Expect 100% packet loss / no route. If this succeeds, STOP and fix the network.
ping -c1 -W2 8.8.8.8 ; echo "exit=$?"
ip route show default          # should be empty or LAN-only
```

---

## A · USER-SPACE NODE RUNTIME (no root required)

Install Node into the operator's home so no system packages are touched.

```bash
# 1. Unpack into ~/.local
mkdir -p "$HOME/.local"
tar -xJf node-v20.*-linux-x64.tar.xz -C "$HOME/.local"
mv "$HOME"/.local/node-v20.*-linux-x64 "$HOME/.local/node"

# 2. Put it on PATH (persist for future shells)
cat >> "$HOME/.bashrc" <<'RC'
export PATH="$HOME/.local/node/bin:$PATH"
RC
export PATH="$HOME/.local/node/bin:$PATH"

# 3. Verify
node --version    # v20.x
npm --version
```

> The production server is the Next.js **standalone** bundle and needs only the
> Node binary above — no global npm installs, no `npx`, no network.

---

## B · PRODUCTION POSTGRESQL ON AN AIR-GAPPED SOCKET

The app talks to Postgres over a **LAN-local TCP socket**. Bind it to the
node's LAN address (or `127.0.0.1` if the DB is co-located) and nothing else.

### B.1 — Initialize a cluster (user-space data dir)

```bash
export PGBIN="/usr/pgsql-17/bin"          # adjust to your install
export PGDATA="$HOME/houbara-pgdata"

"$PGBIN/initdb" -D "$PGDATA" -U postgres \
  --auth-host=scram-sha-256 --auth-local=peer -E UTF8
```

### B.2 — Configure the listen socket + authentication

```bash
# Listen only on loopback + the LAN interface (replace 10.0.0.5 with the node IP)
cat >> "$PGDATA/postgresql.conf" <<'CONF'
listen_addresses = '127.0.0.1,10.0.0.5'
port = 5432
password_encryption = scram-sha-256
CONF

# Allow only the app host on the LAN /24, scram-authenticated. NO 0.0.0.0/0.
cat >> "$PGDATA/pg_hba.conf" <<'HBA'
# TYPE  DATABASE  USER      ADDRESS         METHOD
host    houbara   houbara   10.0.0.0/24     scram-sha-256
host    houbara   houbara   127.0.0.1/32    scram-sha-256
HBA
```

### B.3 — Start the cluster + create role and database

```bash
"$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/server.log" start

"$PGBIN/psql" -U postgres -h 127.0.0.1 <<'SQL'
CREATE ROLE houbara WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_LOCAL_SECRET';
CREATE DATABASE houbara OWNER houbara;
SQL
```

### B.4 — Apply migrations (no schema drift, no dev tooling)

Run from the app directory (see §3) using the **committed** migrations:

```bash
cd "$HOME/houbara"
npx prisma migrate deploy        # applies prisma/migrations/* exactly
```

> Use `migrate deploy` in production — **never** `migrate dev` (which can author
> new migrations / reset data). `prisma generate` is already baked into the
> build artifact; you do not need it here.

---

## 2 · ENVIRONMENT (`.env.production`)

Author this on the node (or carry it in sealed). It never leaves the LAN.

```bash
cat > "$HOME/houbara/.env" <<'ENV'
# Local Postgres on the LAN socket from §B
DATABASE_URL="postgresql://houbara:REPLACE_WITH_STRONG_LOCAL_SECRET@10.0.0.5:5432/houbara?schema=public&connection_limit=10"

# 48-byte random session secret — generate locally, offline:
#   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
AUTH_SECRET="REPLACE_WITH_LOCAL_48_BYTE_RANDOM_SECRET"

SESSION_TTL_SECONDS=28800
SESSION_COOKIE_SECURE=false   # set true only when serving the LAN over TLS
NODE_ENV=production
PORT=3000
HOSTNAME=10.0.0.5             # bind the app to the LAN interface
ENV
chmod 600 "$HOME/houbara/.env"
```

---

## 3 · BUILD & STAGE THE APPLICATION

Perform on the **staging** machine (it may reach the npm registry once to vendor
deps), then ship the result. The node never compiles against the internet.

```bash
# --- staging machine ---
cd houbara
# Fonts MUST be present locally before the build (no Google Fonts at runtime):
ls public/fonts/JetBrainsMono-Regular.woff2 public/fonts/NotoNaskhArabic-Regular.woff2

npm ci                         # reproducible install from package-lock.json
npm run build                  # = prisma generate && next build && postbuild-assets

# Package the self-contained bundle + the bits standalone needs at runtime
tar -czf houbara-build.tar.gz \
  .next/standalone .next/static public prisma package.json
```

```bash
# --- air-gapped node ---
mkdir -p "$HOME/houbara" && cd "$HOME/houbara"
tar -xzf /media/usb/houbara-build.tar.gz
```

---

## C · POST-BUILD ASSET REPLICATION (offline self-containment)

`output: 'standalone'` **omits** `public/` (the bundled JetBrains Mono / Noto
Naskh Arabic fonts and CSS) and `.next/static/`. The build script runs the
replicator automatically, but **run it explicitly on the node** if you unpacked
a raw `.next/` rather than the pre-replicated bundle:

```bash
cd "$HOME/houbara"
node scripts/postbuild-assets.mjs
```

Expected output:

```
Replicating offline assets into standalone bundle…
  ✓ copied public → .next/standalone/public
  ✓ copied .next/static → .next/standalone/.next/static
Standalone bundle is now self-contained for air-gapped deploy.
```

**Verify the fonts actually landed** (a blank box on screen = missing font):

```bash
ls .next/standalone/public/fonts/*.woff2
```

---

## 3.1 · SEED OPERATIONAL DATA (first deploy only)

Create the four role users + canonical blocks/cages, then optionally ingest the
historical 2024 spreadsheets.

```bash
cd "$HOME/houbara"

# Strong per-role passphrases (idempotent; safe to re-run)
SEED_ADMIN_PASSWORD='…' SEED_BREEDING_PASSWORD='…' \
SEED_INCUBATION_PASSWORD='…' SEED_VET_PASSWORD='…' \
  npx tsx prisma/seed.ts

# Optional: ingest historical records (idempotent, pool-safe, chunked)
npx tsx scripts/import-chart2024.ts /media/usb/CHART2024.xlsx
npx tsx scripts/import-incub2024.ts /media/usb/INCUB\ 2024.xlsx
```

> The seed refuses to run under `NODE_ENV=production` unless you pass
> `SEED_ALLOW_PRODUCTION=true` — a deliberate guard against wiping live
> credentials. Set it only on the genuine first run.

---

## D · LAUNCH IN PRODUCTION (standalone)

```bash
cd "$HOME/houbara"
npm run start:standalone        # = node .next/standalone/server.js
```

The server reads `.env`, binds to `HOSTNAME:PORT`, and serves the HUD over the
LAN. Confirm:

```bash
curl -fsS http://10.0.0.5:3000/login | grep -q "SECURE LOCAL ACCESS" \
  && echo "UP" || echo "DOWN"
```

### Keep it running across reboots (user systemd unit — still no root)

```bash
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/houbara.service" <<UNIT
[Unit]
Description=Houbara Sanctuary ERP (standalone)
After=network.target

[Service]
WorkingDirectory=%h/houbara
EnvironmentFile=%h/houbara/.env
ExecStart=%h/.local/node/bin/node %h/houbara/.next/standalone/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
UNIT

loginctl enable-linger "$USER"          # start at boot without an active login
systemctl --user daemon-reload
systemctl --user enable --now houbara
systemctl --user status houbara --no-pager
```

---

## VERIFICATION CHECKLIST

```
[ ] node --version → v20.x, on PATH
[ ] ping 8.8.8.8 fails (node is isolated)
[ ] psql -U houbara -h 10.0.0.5 -d houbara -c '\dt' lists 11 tables
[ ] prisma migrate deploy → "No pending migrations"
[ ] .next/standalone/public/fonts/*.woff2 present
[ ] curl /login returns the HUD (HTTP 200)
[ ] Login as admin → dashboard renders; EN⇄AR toggle flips dir=rtl
[ ] Wrong-role user hitting /dashboard/incubation → /dashboard/403 panel
[ ] systemctl --user status houbara → active (running)
```

---

## HARDENING (air-gap defence-in-depth)

```bash
# 1. Host firewall: expose ONLY the app + DB ports to the LAN /24
sudo ufw default deny incoming
sudo ufw allow from 10.0.0.0/24 to any port 3000 proto tcp
sudo ufw allow from 10.0.0.0/24 to any port 5432 proto tcp
sudo ufw enable

# 2. Lock file permissions on secrets
chmod 600 "$HOME/houbara/.env" "$PGDATA/server.log"
```

- **TLS (recommended):** front the app with a LAN-only reverse proxy holding an
  internal CA cert, then set `SESSION_COOKIE_SECURE=true` and re-launch.
- CSP is already locked to `'self'` in `next.config.mjs` — no off-LAN origin can
  load. Do not relax it.
- Rotate `AUTH_SECRET` by regenerating it and restarting; all sessions
  invalidate immediately (signatures no longer verify).

---

## BACKUPS (local, offline)

```bash
# Nightly logical dump to local disk (add to user crontab)
mkdir -p "$HOME/houbara-backups"
( crontab -l 2>/dev/null; \
  echo "30 2 * * * /usr/pgsql-17/bin/pg_dump -U houbara -h 127.0.0.1 houbara \
        | gzip > \$HOME/houbara-backups/houbara-\$(date +\%F).sql.gz" ) | crontab -

# Restore (disaster recovery)
gunzip -c houbara-backups/houbara-YYYY-MM-DD.sql.gz \
  | /usr/pgsql-17/bin/psql -U houbara -h 127.0.0.1 houbara
```

---

## TROUBLESHOOTING

| Symptom | Likely cause | Fix |
|---|---|---|
| Blank squares instead of Arabic text | Noto Naskh Arabic font not bundled | Place `.woff2` in `public/fonts/`, rebuild, re-run `postbuild-assets.mjs` |
| `Module not found` at startup | Unpacked `.next` without `public`/`static` | Re-run §C replication |
| `AUTH_SECRET missing or too short` | `.env` not loaded / secret < 32 chars | Fix `.env`, regenerate 48-byte secret |
| `P1001 can't reach database` | Wrong `DATABASE_URL` host/port or `pg_hba` | Check §B.2 LAN address + scram entry |
| 500 on every page after deploy | Migrations not applied | `npx prisma migrate deploy` |
| Login always fails | No seeded users | Run §3.1 seed with passphrases |
| 401 JSON on dashboard APIs | Session cookie blocked | Ensure same-origin LAN host; `SESSION_COOKIE_SECURE=false` on plain HTTP |
| Importer reports `0 events` | Wrong header-row offset for a new sheet | Pass the correct 0-based header row (CHART2024 = row 8) |

---

```
END OF RUNBOOK · KEEP A PRINTED COPY AT THE SANCTUARY NODE
```
