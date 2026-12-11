from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile

from accounts.models import User

from .models import Category, House, HouseMedia

# Every category slug must have a matching JPEG in backend/seed_assets/.
CATEGORY_SLUGS = (
    "self-contain",
    "1-bedroom-flat",
    "2-bedroom-flat",
    "3-bedroom-flat",
    "duplex",
    "shop",
)


def seed_assets_dir() -> Path:
    return Path(settings.BASE_DIR) / "seed_assets"


def photo_bytes_for_slug(slug: str) -> tuple[bytes, str]:
    if slug not in CATEGORY_SLUGS:
        raise ValueError(f"Unknown category slug: {slug}")
    asset = seed_assets_dir() / f"{slug}.jpg"
    if not asset.is_file():
        raise FileNotFoundError(
            f"Missing {asset}. Add a real property photo for this category (see seed_assets/ATTRIBUTION.md)."
        )
    return asset.read_bytes(), asset.name


def sync_all_category_covers() -> int:
    updated = 0
    for slug in CATEGORY_SLUGS:
        category = Category.objects.filter(slug=slug).first()
        if category is None:
            continue
        payload, _ = photo_bytes_for_slug(slug)
        if category.cover:
            category.cover.delete(save=False)
        category.cover.save(f"{slug}-cover.jpg", ContentFile(payload), save=True)
        updated += 1
    return updated


def sync_demo_listing_photos(landlord: User) -> int:
    updated = 0
    for house in House.objects.filter(landlord=landlord).select_related("category"):
        slug = house.category.slug
        if slug not in CATEGORY_SLUGS:
            continue
        payload, filename = photo_bytes_for_slug(slug)
        media = house.media.filter(kind=HouseMedia.Kind.PHOTO).order_by("sort_order", "id").first()
        if media is None:
            media = HouseMedia(house=house, kind=HouseMedia.Kind.PHOTO, room_label="Main photo", sort_order=0)
        elif media.image:
            media.image.delete(save=False)
        media.image.save(filename, ContentFile(payload), save=True)
        updated += 1
    return updated