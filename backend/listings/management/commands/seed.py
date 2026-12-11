import io
from datetime import date
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from PIL import Image, ImageDraw

from accounts.models import LandlordProfile, User
from listings.models import Category, House, HouseMedia, PlatformSetting, RenovationUpdate

CATEGORIES = [
    ("Self Contain", "self-contain"),
    ("1 Bedroom Flat", "1-bedroom-flat"),
    ("2 Bedroom Flat", "2-bedroom-flat"),
    ("3 Bedroom Flat", "3-bedroom-flat"),
    ("Duplex", "duplex"),
    ("Shop", "shop"),
]

HOUSES = [
    {
        "slug": "self-contain",
        "title": "Modern Self Contain",
        "description": "Clean self-contained room with tiled floor, prepaid meter and good water supply.",
        "location_text": "12 Yaba Road, Yaba",
        "city": "Lagos",
        "lat": 6.515,
        "lng": 3.379,
        "vacant_space": 1,
        "house_status": House.Status.AVAILABLE,
        "rent_naira": 900_000,
        "color": (194, 65, 12),
        "photo_name": "baathroom.jpg",
        "room_label": "Bathroom",
    },
    {
        "slug": "1-bedroom-flat",
        "title": "Cozy 1 Bedroom Flat",
        "description": "One-bedroom flat with a separate living room, fitted kitchen and secure compound.",
        "location_text": "45 Surulere Street",
        "city": "Lagos",
        "lat": 6.4969,
        "lng": 3.3556,
        "vacant_space": 1,
        "house_status": House.Status.AVAILABLE,
        "rent_naira": 1_500_000,
        "color": (14, 116, 144),
        "photo_name": "Empty Room.jpg",
        "room_label": "Living room",
    },
    {
        "slug": "2-bedroom-flat",
        "title": "Spacious 2 Bedroom Flat",
        "description": "Two bedrooms, spacious living room and private balcony in a quiet, secure estate.",
        "location_text": "456 Lekki Phase 1",
        "city": "Lagos",
        "lat": 6.4474,
        "lng": 3.4745,
        "vacant_space": 2,
        "house_status": House.Status.AVAILABLE,
        "rent_naira": 2_800_000,
        "color": (22, 101, 52),
        "photo_name": None,
        "room_label": "Exterior",
    },
    {
        "slug": "3-bedroom-flat",
        "title": "Luxury 3 Bedroom Flat",
        "description": "Premium finishes, ample parking and 24/7 security. Walking distance to shops.",
        "location_text": "789 Ikoyi Road",
        "city": "Lagos",
        "lat": 6.455,
        "lng": 3.435,
        "vacant_space": 3,
        "house_status": House.Status.AVAILABLE,
        "rent_naira": 6_500_000,
        "color": (30, 64, 175),
        "photo_name": None,
        "room_label": "Exterior",
    },
    {
        "slug": "duplex",
        "title": "Family Duplex",
        "description": "Four-bedroom duplex with boys quarters. The living areas are being repainted before the next tenant moves in.",
        "location_text": "3 Maitama District",
        "city": "Abuja",
        "lat": 9.083,
        "lng": 7.493,
        "vacant_space": 4,
        "house_status": House.Status.UNDER_RENOVATION,
        "rent_naira": 9_000_000,
        "color": (109, 40, 217),
        "photo_name": None,
        "room_label": "Exterior",
    },
]


def jpeg_bytes(color, label):
    image = Image.new("RGB", (960, 720), color)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 600, 960, 720), fill=(28, 25, 23))
    draw.text((36, 640), label, fill=(255, 255, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85)
    return buffer.getvalue()


def ensure_user(username, password, **fields):
    user, created = User.objects.get_or_create(username=username, defaults=fields)
    if created:
        user.set_password(password)
        user.save()
    return user, created


class Command(BaseCommand):
    help = "Load categories, platform settings, demo accounts and sample listings."

    def handle(self, *args, **options):
        PlatformSetting.objects.update_or_create(key="fee_rate", defaults={"value": "0.15"})
        PlatformSetting.objects.update_or_create(key="max_videos", defaults={"value": "3"})
        PlatformSetting.objects.update_or_create(key="max_video_seconds", defaults={"value": "180"})
        PlatformSetting.objects.update_or_create(key="max_video_size_mb", defaults={"value": "150"})

        categories = {}
        for name, slug in CATEGORIES:
            category, _ = Category.objects.get_or_create(slug=slug, defaults={"name": name})
            categories[slug] = category

        admin, admin_created = ensure_user(
            "admin",
            "HousehuntAdmin1",
            email="admin@househunt.local",
            full_name="Platform Admin",
            phone="+2348000000000",
            role=User.Role.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        if admin_created:
            admin.is_staff = True
            admin.is_superuser = True
            admin.role = User.Role.ADMIN
            admin.save()

        ada, _ = ensure_user(
            "ada",
            "LandlordPass1",
            email="ada@househunt.local",
            full_name="Ada Okonkwo",
            phone="+2348010000001",
            role=User.Role.LANDLORD,
        )
        ensure_user(
            "tunde",
            "TenantPass1",
            email="tunde@househunt.local",
            full_name="Tunde Bakare",
            phone="+2348020000002",
            role=User.Role.TENANT,
        )

        profile, profile_created = LandlordProfile.objects.get_or_create(user=ada)
        if not profile.date_of_birth:
            profile.date_of_birth = date(1992, 4, 12)
        if not profile.bank_code:
            profile.bank_code = "058"
            profile.bank_account_name = "Ada Okonkwo"
            profile.account_number_last4 = "4321"
        if profile_created:
            profile.verified = True
        if not profile.id_document:
            profile.id_document.save("ada-id.jpg", ContentFile(jpeg_bytes((28, 25, 23), "Ada Okonkwo — demo ID")), save=False)
        profile.save()

        if ada.houses.exists():
            self.stdout.write("Sample houses already exist; left them in place.")
        else:
            legacy = Path(settings.BASE_DIR).parent / "legacy"
            duplex = None
            for spec in HOUSES:
                house = House.objects.create(
                    landlord=ada,
                    title=spec["title"],
                    description=spec["description"],
                    house_type=spec["slug"],
                    category=categories[spec["slug"]],
                    location_text=spec["location_text"],
                    city=spec["city"],
                    lat=spec["lat"],
                    lng=spec["lng"],
                    vacant_space=spec["vacant_space"],
                    house_status=spec["house_status"],
                    annual_rent_kobo=spec["rent_naira"] * 100,
                    tenancy_period_months=12,
                    is_available=True,
                    approval_status=House.Approval.APPROVED,
                )
                photo_path = legacy / spec["photo_name"] if spec["photo_name"] else None
                if photo_path and photo_path.exists():
                    payload = photo_path.read_bytes()
                    filename = photo_path.name.replace(" ", "-").lower()
                else:
                    payload = jpeg_bytes(spec["color"], spec["title"])
                    filename = f"{spec['slug']}.jpg"
                media = HouseMedia(house=house, kind=HouseMedia.Kind.PHOTO, room_label=spec["room_label"], sort_order=0)
                media.image.save(filename, ContentFile(payload), save=True)
                if spec["slug"] == "duplex":
                    duplex = house
            if duplex:
                RenovationUpdate.objects.create(
                    house=duplex,
                    area=RenovationUpdate.Area.HOUSE,
                    area_label="Whole house repaint",
                    percent_complete=60,
                    note="Exterior and living areas painted.",
                )
                RenovationUpdate.objects.create(
                    house=duplex,
                    area=RenovationUpdate.Area.ROOM,
                    area_label="Master bedroom",
                    percent_complete=35,
                    note="Wardrobe fitting in progress.",
                )

        self.stdout.write(self.style.SUCCESS("Seed complete."))
        self.stdout.write("Demo accounts (password is only set when the user is first created):")
        self.stdout.write("  admin / HousehuntAdmin1")
        self.stdout.write("  ada   / LandlordPass1")
        self.stdout.write("  tunde / TenantPass1")
