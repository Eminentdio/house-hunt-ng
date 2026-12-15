# HouseHunt NG

A rental marketplace for Nigeria that connects tenants directly with landlords. The running app is a Django API, PostgreSQL, and a Next.js frontend.

The previous Vite + Supabase client is kept in `legacy/` for reference.

## Layout

| Folder | What it is |
| --- | --- |
| `backend/` | Django REST API |
| `frontend/` | Next.js app |
| `legacy/` | Original Vite + Supabase client |
| `docker-compose.yml` | Postgres 16, Django API, and Next.js, started together |

Port 5432 and 8000 are often already taken on this machine, so Postgres is on **5436** and the API is published on **8010**. Uploaded photos, videos, and ID files stay on disk under `backend/media` and `backend/private_media`.

## Run it locally

One command starts the database, the API, and the website:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The API is [http://localhost:8010](http://localhost:8010).

`backend/.env` must exist before compose starts. Leave `POSTGRES_HOST=localhost` in that file for a host-side Django process; compose overrides it to `db` inside the API container. Add `BACHS_API_KEY` and `BACHS_WEBHOOK_SECRET` from the Bachs dashboard when you want live checkout. Without a key, Pay with Bachs explains that payments are not configured.

Stop any process already using ports 3000 or 8010 before `docker compose up`.

### Deploy on Railway (dwell.direct.ng)

Production Dockerfiles and env guidance: **[docs/railway-deploy.md](docs/railway-deploy.md)**. Use service root directories `backend/` and `frontend/` with `Dockerfile.railway` on your Railway account.

### Run the pieces yourself

```bash
docker compose up -d db
```

### API

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed
python manage.py runserver 8010
```

### Web

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`python manage.py test` runs the API checks against Postgres (signup cannot create an admin, unverified listings cannot be approved, a price change sends a listing back to review, a house stops at 3 videos, and only the last 4 digits of a bank account are stored).

## Demo accounts

Created by `seed` the first time each username is missing:

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `HousehuntAdmin1` | Admin, also the Django admin at `/admin/` |
| `ada` | `LandlordPass1` | Verified landlord with sample listings |
| `tunde` | `TenantPass1` | Tenant |

## What the API covers

- Username login, tenant or landlord signup, and role-guarded dashboards. Admin users are created with `seed` or Django admin, not the signup form.
- Categories, search, and public listings that are approved and available.
- Landlord profile and ID upload. The full account number is never stored, only the last 4 digits. ID files are outside the public media folder.
- House create and edit, photos, up to 3 videos, and renovation notes.
- Admin review of landlords, listings, and videos. An unverified landlord cannot be approved, and an admin cannot approve their own listing.
- Changing rent, location, or category on an approved listing returns it to review.
- Saved homes and inspection requests.
- Rent is stored in kobo. The 15% platform fee is calculated on the server and shown next to the landlord's price.
- Tenants pay rent plus the fee through Bachs checkout. A verified `collection.succeeded` webhook marks the payment held. An admin can then mark that rent released. Bachs does not pay the landlord out from this app; release is the local escrow status.
- Address fields use Google Places, limited to Nigeria. The key stays in `GOOGLE_PLACES_API_KEY` on the API. Picking a suggestion fills the street, city, and coordinates.
