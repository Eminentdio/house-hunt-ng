# Demo property photos

Each category needs a **real property photo** named `{slug}.jpg` (960×720 or larger).

| Filename | Category |
|----------|----------|
| `self-contain.jpg` | Self Contain |
| `1-bedroom-flat.jpg` | 1 Bedroom Flat |
| `2-bedroom-flat.jpg` | 2 Bedroom Flat |
| `3-bedroom-flat.jpg` | 3 Bedroom Flat |
| `duplex.jpg` | Duplex |
| `shop.jpg` | Shop |

These files are **bundled in the repo** — the running app does not download images from the internet. Sources and licenses are listed in [ATTRIBUTION.md](ATTRIBUTION.md).

Refresh covers and demo listing photos:

```bash
cd backend && .venv/bin/python manage.py seed
```