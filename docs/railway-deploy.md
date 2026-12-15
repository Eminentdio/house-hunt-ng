# Deploy Dwell Direct (HouseHunt) on Railway

This guide deploys **three Railway services** from this monorepo on your **dwell.direct.ng** Railway account:

1. **Postgres** (Railway plugin)
2. **API** — Django backend
3. **Web** — Next.js frontend

Recommended custom domains:

| Service | Custom domain | Example env |
|--------|----------------|-------------|
| Web | `https://dwell.direct.ng` (and `www` if you use it) | `PUBLIC_APP_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_URL` (build arg) |
| API | `https://api.dwell.direct.ng` | `DJANGO_ALLOWED_HOSTS`, Bachs webhook URL |

---

## 0. Account and plan

Use the Railway **workspace** where **dwell.direct.ng** DNS/custom domains are configured (often a team workspace, not your personal default).

The CLI account you use must match that workspace:

```bash
railway logout && railway login
railway whoami --json   # confirm workspaces
```

Railway’s **free tier** caps how many databases/services you can run. If `railway add` fails with *“Free plan resource provision limit exceeded”*, remove unused services in another project, upgrade the plan, or deploy under the workspace tied to **dwell.direct.ng**.

A project named **`dwell-direct`** may already exist on your machine (`backend/.railway` link file). Run `railway link` and pick that project, or delete the empty project in the Railway dashboard if you want a clean start.

## 1. Create the project

1. Sign in at [railway.com](https://railway.com) with the account that owns **dwell.direct.ng**.
2. **New Project** → name it e.g. `dwell-direct`.
3. **Add PostgreSQL** (Database → PostgreSQL). Railway injects `DATABASE_URL` into linked services.

---

## 2. Backend (API) service

1. **New** → **GitHub Repo** (or **Empty Service** + connect repo) → select this repository.
2. Open the service **Settings**:
   - **Root Directory**: `backend`
   - **Builder**: Dockerfile (`Dockerfile.railway` is referenced by `railway.toml` in that folder).
3. **Variables** — set at minimum:

```env
DJANGO_SECRET_KEY=<long-random-string>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=api.dwell.direct.ng,.railway.app
CORS_ORIGINS=https://dwell.direct.ng,https://www.dwell.direct.ng
CSRF_TRUSTED_ORIGINS=https://dwell.direct.ng,https://www.dwell.direct.ng
PUBLIC_APP_URL=https://dwell.direct.ng

# Linked from Postgres service (Railway often sets this when you “Connect” the DB):
# DATABASE_URL=postgresql://...

BACHS_API_KEY=<your-key>
BACHS_WEBHOOK_SECRET=<your-secret>
BACHS_API_BASE=https://api.bachs.io
GOOGLE_PLACES_API_KEY=<optional>

EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=<smtp-host>
EMAIL_PORT=587
EMAIL_HOST_USER=<user>
EMAIL_HOST_PASSWORD=<password>
EMAIL_USE_TLS=True
DEFAULT_FROM_EMAIL=noreply@dwell.direct.ng

RUN_SEED=true
```

4. **Networking** → **Generate Domain** (for testing), then **Custom Domain** → `api.dwell.direct.ng`. Add the DNS records Railway shows at your DNS provider for `dwell.direct.ng`.
5. **Connect** the Postgres plugin to this service so `DATABASE_URL` is available.
6. **Volumes** (recommended): mount a volume on `/app/media` (and optionally `/app/private_media`) so uploads survive redeploys.

7. Deploy. On start, the container runs migrations, `collectstatic`, optional `seed`, then **Gunicorn**.

**Bachs webhook URL** (after API domain is live):

`https://api.dwell.direct.ng/api/webhooks/bachs/`

---

## 3. Frontend (Web) service

1. Add another service from the **same repo**.
2. **Root Directory**: `frontend`
3. **Dockerfile**: `Dockerfile.railway`

**Critical — build-time variable** (Next.js bakes this into the client bundle):

| Variable | Value |
|----------|--------|
| `NEXT_PUBLIC_API_URL` | `https://api.dwell.direct.ng` |

In Railway: **Variables** → for `NEXT_PUBLIC_API_URL`, ensure it applies at **build** time (Railway variable scope: build + deploy).

Optional **Docker build arg** (if build does not pick up env): in service settings, set custom build argument `NEXT_PUBLIC_API_URL` to the same URL.

4. **Networking** → custom domain `dwell.direct.ng` (and `www` if needed).
5. Deploy.

---

## 4. Smoke test

- `https://api.dwell.direct.ng/api/health/` → should return OK JSON.
- Open `https://dwell.direct.ng` → categories/listings load.
- Log in with seeded demo users only if `RUN_SEED=true` on first deploy (`admin` / `HousehuntAdmin1`, etc. — change passwords in production).

---

## 5. CLI deploy (optional)

```bash
npm i -g @railway/cli
railway login
cd backend && railway link   # pick dwell-direct project + API service
railway up

cd ../frontend && railway link   # link Web service
railway variables set NEXT_PUBLIC_API_URL=https://api.dwell.direct.ng
railway up
```

---

## 6. Production notes

- Set `RUN_SEED=false` after the first successful deploy if you do not want demo data refreshed.
- Rotate demo passwords and create real admin users.
- For heavy traffic, plan **S3-compatible storage** for `media/` instead of a single volume.
- Local development is unchanged: `docker compose up` and dev Dockerfiles still use `runserver` / `next dev`.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| 502 / crash on API start | Check deploy logs; DB not linked → set `DATABASE_URL`. SSL errors locally with URL → `POSTGRES_SSLMODE=disable`. |
| CORS errors in browser | `CORS_ORIGINS` must exactly match the browser origin (scheme + host, no trailing slash). |
| API calls go to `localhost` | Rebuild frontend with `NEXT_PUBLIC_API_URL` set at **build** time. |
| Missing images after redeploy | Attach Railway **volume** on `/app/media` or use object storage. |