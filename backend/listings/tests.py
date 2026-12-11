import io
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import LandlordProfile, User
from listings.models import Category, House

MEDIA_ROOT = tempfile.mkdtemp()
PRIVATE_ROOT = tempfile.mkdtemp()


def jpeg(name="room.jpg"):
    buffer = io.BytesIO()
    Image.new("RGB", (16, 16), (234, 88, 12)).save(buffer, format="JPEG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")


@override_settings(MEDIA_ROOT=MEDIA_ROOT, PRIVATE_MEDIA_ROOT=PRIVATE_ROOT)
class HouseHuntApiTests(APITestCase):
    password = "Househunt1"

    def setUp(self):
        self.category = Category.objects.create(name="Self Contain", slug="self-contain")
        self.landlord = self.make_user("ada", User.Role.LANDLORD)
        self.tenant = self.make_user("tunde", User.Role.TENANT)
        self.admin = self.make_user("boss", User.Role.ADMIN)
        LandlordProfile.objects.create(user=self.landlord)

    def make_user(self, username, role):
        user = User(
            username=username,
            email=f"{username}@example.com",
            full_name=username.title(),
            phone="+2348012345678",
            role=role,
        )
        user.set_password(self.password)
        user.save()
        return user

    def login(self, username):
        response = self.client.post(
            "/api/auth/token/",
            {"username": username, "password": self.password},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        return response

    def house_payload(self, **overrides):
        payload = {
            "title": "Clean self contain in Yaba",
            "description": "Tiled room with prepaid meter, running water and a secure compound gate.",
            "category_id": str(self.category.id),
            "location_text": "12 Yaba Road, Yaba",
            "city": "Lagos",
            "lat": 6.515,
            "lng": 3.379,
            "vacant_space": 1,
            "house_status": "available",
            "rent_naira": 900000,
            "tenancy_period_months": 12,
            "is_available": True,
        }
        payload.update(overrides)
        return payload

    def test_register_rejects_admin_and_login_is_case_insensitive(self):
        rejected = self.client.post(
            "/api/auth/register/",
            {
                "username": "root",
                "password": self.password,
                "full_name": "Root User",
                "email": "root@example.com",
                "phone": "+2348099999999",
                "role": "admin",
            },
            format="json",
        )
        self.assertEqual(rejected.status_code, 400)

        created = self.client.post(
            "/api/auth/register/",
            {
                "username": "NewTenant",
                "password": self.password,
                "full_name": "New Tenant",
                "email": "new.tenant@example.com",
                "phone": "+2348088888888",
                "role": "tenant",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertFalse(User.objects.filter(role=User.Role.ADMIN, username__iexact="root").exists())
        logged_in = self.client.post(
            "/api/auth/token/",
            {"username": "newtenant", "password": self.password},
            format="json",
        )
        self.assertEqual(logged_in.status_code, 200)
        self.assertEqual(logged_in.data["user"]["role"], "tenant")

    def test_pending_listing_stays_hidden_until_a_verified_landlord_is_approved(self):
        self.login("ada")
        created = self.client.post("/api/me/houses/", self.house_payload(), format="json")
        self.assertEqual(created.status_code, 201, created.content)
        house_id = created.data["id"]
        self.assertEqual(created.data["approval_status"], "draft")
        submitted = self.client.post(f"/api/me/houses/{house_id}/submit/")
        self.assertEqual(submitted.status_code, 400)

        profile = self.landlord.landlord_profile
        profile.date_of_birth = "1990-01-01"
        profile.bank_code = "058"
        profile.bank_account_name = "Ada"
        profile.account_number_last4 = "4321"
        profile.id_document.save("id.jpg", jpeg("id.jpg"), save=True)
        profile.verified = True
        profile.save()
        submitted = self.client.post(f"/api/me/houses/{house_id}/submit/")
        self.assertEqual(submitted.status_code, 200)
        self.assertEqual(submitted.data["approval_status"], "pending")

        self.client.credentials()
        hidden = self.client.get("/api/houses/")
        self.assertEqual(hidden.data["count"], 0)
        missing = self.client.get(f"/api/houses/{house_id}/")
        self.assertEqual(missing.status_code, 404)

        self.login("boss")
        blocked = self.client.post(
            f"/api/admin/houses/{house_id}/review/",
            {"approval_status": "approved"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 400)

        approved = self.client.post(
            f"/api/admin/houses/{house_id}/review/",
            {
                "approval_status": "approved",
                "verification_checks": {
                    "identity_confirmed": True,
                    "physical_inspected": True,
                    "location_confirmed": True,
                },
            },
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.content)
        self.client.credentials()
        visible = self.client.get("/api/houses/")
        self.assertEqual(visible.data["count"], 1)
        self.assertEqual(visible.data["results"][0]["fee_kobo"], 13_500_000)

    def test_price_change_sends_an_approved_listing_back_to_review(self):
        house = House.objects.create(
            landlord=self.landlord,
            title="Clean self contain in Yaba",
            description="Tiled room with prepaid meter, running water and a secure compound gate.",
            house_type="self-contain",
            category=self.category,
            location_text="12 Yaba Road, Yaba",
            city="Lagos",
            annual_rent_kobo=90_000_000,
            approval_status=House.Approval.APPROVED,
            is_available=True,
        )
        profile = self.landlord.landlord_profile
        profile.verified = True
        profile.save()
        self.login("ada")
        updated = self.client.patch(f"/api/me/houses/{house.id}/", {"rent_naira": 950000}, format="json")
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.data["approval_status"], "pending")
        self.assertEqual(updated.data["annual_rent_kobo"], 95_000_000)

    def test_bank_account_stores_only_the_last_four_digits(self):
        self.login("ada")
        saved = self.client.patch(
            "/api/auth/me/landlord-profile/",
            {
                "date_of_birth": "1992-04-12",
                "bank_code": "058",
                "bank_account_name": "Ada Okonkwo",
                "account_number": "0123456789",
            },
            format="json",
        )
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.data["account_number_last4"], "6789")
        self.assertNotIn("0123456789", saved.content.decode())
        profile = LandlordProfile.objects.get(user=self.landlord)
        self.assertEqual(profile.account_number_last4, "6789")

    def test_a_house_cannot_have_more_than_three_videos(self):
        house = House.objects.create(
            landlord=self.landlord,
            title="Clean self contain in Yaba",
            description="Tiled room with prepaid meter, running water and a secure compound gate.",
            house_type="self-contain",
            category=self.category,
            location_text="12 Yaba Road, Yaba",
            city="Lagos",
            annual_rent_kobo=90_000_000,
        )
        self.login("ada")
        for index in range(3):
            upload = SimpleUploadedFile(f"clip-{index}.mp4", b"video-bytes", content_type="video/mp4")
            response = self.client.post(
                f"/api/me/houses/{house.id}/videos/",
                {"file": upload, "area_label": f"Room {index}"},
                format="multipart",
            )
            self.assertEqual(response.status_code, 201, response.content)
        extra = SimpleUploadedFile("clip-extra.mp4", b"video-bytes", content_type="video/mp4")
        rejected = self.client.post(
            f"/api/me/houses/{house.id}/videos/",
            {"file": extra, "area_label": "Kitchen"},
            format="multipart",
        )
        self.assertEqual(rejected.status_code, 400)
        self.assertEqual(house.videos.count(), 3)


@override_settings(
    BACHS_API_KEY="sk_sandbox_test",
    BACHS_WEBHOOK_SECRET="whsec_test",
    PUBLIC_APP_URL="http://localhost:3000",
)
class BachsPaymentTests(APITestCase):
    password = "Househunt1"

    def setUp(self):
        from accounts.models import User

        category = Category.objects.create(name="Self Contain", slug="self-contain")
        landlord = User(username="ada", email="ada@example.com", full_name="Ada", phone="+2348011111111", role=User.Role.LANDLORD)
        landlord.set_password(self.password)
        landlord.save()
        tenant = User(username="tunde", email="tunde@example.com", full_name="Tunde Bakare", phone="+2348022222222", role=User.Role.TENANT)
        tenant.set_password(self.password)
        tenant.save()
        self.tenant = tenant
        self.house = House.objects.create(
            landlord=landlord,
            title="Clean self contain in Yaba",
            description="Tiled room with prepaid meter, running water and a secure compound gate.",
            house_type="self-contain",
            category=category,
            location_text="12 Yaba Road, Yaba",
            city="Lagos",
            annual_rent_kobo=90_000_000,
            approval_status=House.Approval.APPROVED,
            is_available=True,
        )

    def auth_tenant(self):
        response = self.client.post("/api/auth/token/", {"username": "tunde", "password": self.password}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")

    def test_checkout_charges_rent_plus_fee_in_naira(self):
        from unittest.mock import patch

        from listings.bachs import checkout_payload
        from listings.models import Payment

        self.auth_tenant()

        class FakeResponse:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"checkout_id":"chk_test","checkout_url":"https://checkout.bachs.io/c/test"}'

        with patch("listings.bachs.urllib.request.urlopen", return_value=FakeResponse()):
            response = self.client.post(f"/api/houses/{self.house.id}/checkout/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["checkout_url"], "https://checkout.bachs.io/c/test")
        payment = Payment.objects.get()
        payload = checkout_payload(payment, self.tenant, "http://localhost:3000/ok", "http://localhost:3000/cancel")
        self.assertEqual(payload["pricing"], {"currency": "NGN", "amount": "1035000.00"})
        self.assertEqual(payload["payment_method_types"], ["NGN_CARD", "NGN_BANK_TRANSFER"])
        self.assertEqual(payload["reference"], str(payment.id))

    def test_webhook_holds_matching_rent_and_rejects_a_bad_signature(self):
        import hashlib
        import hmac
        import json
        import time

        from listings.models import Agreement, Payment

        agreement = Agreement.objects.create(house=self.house, tenant=self.tenant, terms_snapshot="terms", tenant_signed_name="Tunde")
        payment = Payment.objects.create(
            agreement=agreement,
            rent_kobo=90_000_000,
            fee_kobo=13_500_000,
            total_kobo=103_500_000,
            fee_rate="0.1500",
        )
        body = json.dumps(
            {
                "id": "evt_rent_1",
                "type": "collection.succeeded",
                "data": {"reference": str(payment.id), "amount": "1035000.00", "currency": "NGN", "charge_id": "ch_1"},
            }
        ).encode()
        timestamp = int(time.time())
        signature = hmac.new(b"whsec_test", f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()
        bad = self.client.post(
            "/api/webhooks/bachs/",
            data=body,
            content_type="application/json",
            HTTP_X_BACHS_SIGNATURE_V2=f"t={timestamp},v1=deadbeef",
        )
        self.assertEqual(bad.status_code, 400)
        good = self.client.post(
            "/api/webhooks/bachs/",
            data=body,
            content_type="application/json",
            HTTP_X_BACHS_SIGNATURE_V2=f"t={timestamp},v1={signature}",
        )
        self.assertEqual(good.status_code, 200)
        payment.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.HELD)
        again = self.client.post(
            "/api/webhooks/bachs/",
            data=body,
            content_type="application/json",
            HTTP_X_BACHS_SIGNATURE_V2=f"t={timestamp},v1={signature}",
        )
        self.assertEqual(again.status_code, 200)


class WalletTests(APITestCase):
    def setUp(self):
        from listings.models import LandlordWallet, WalletLedgerEntry
        from listings.wallet import credit_rent_release, get_or_create_wallet, wallet_balance

        self.get_or_create_wallet = get_or_create_wallet
        self.wallet_balance = wallet_balance
        self.credit_rent_release = credit_rent_release
        self.WalletLedgerEntry = WalletLedgerEntry
        self.LandlordWallet = LandlordWallet

    def test_release_credits_landlord_once(self):
        from listings.models import Agreement, House, Payment, Category

        landlord = User.objects.create_user(
            username="walletlord",
            password="WalletPass1",
            email="wallet@example.com",
            full_name="Wallet Lord",
            phone="+2348033333333",
            role=User.Role.LANDLORD,
        )
        LandlordProfile.objects.create(user=landlord, verified=True, bank_code="058", account_number_last4="9999")
        tenant = User.objects.create_user(
            username="wallettenant",
            password="WalletPass1",
            email="tenant@example.com",
            full_name="Wallet Tenant",
            phone="+2348044444444",
            role=User.Role.TENANT,
        )
        category = Category.objects.create(name="Flat", slug="flat-wallet")
        house = House.objects.create(
            landlord=landlord,
            title="Wallet test flat",
            description="A clean flat for wallet testing in Lagos with enough detail.",
            house_type="flat-wallet",
            category=category,
            location_text="1 Test Road",
            city="Lagos",
            annual_rent_kobo=1_000_000_00,
            approval_status=House.Approval.APPROVED,
        )
        agreement = Agreement.objects.create(house=house, tenant=tenant, terms_snapshot="t", tenant_signed_name="T")
        payment = Payment.objects.create(
            agreement=agreement,
            rent_kobo=1_000_000_00,
            fee_kobo=150_000_00,
            total_kobo=1_150_000_00,
            fee_rate="0.1500",
            status=Payment.Status.HELD,
        )
        wallet = self.get_or_create_wallet(landlord)
        entry = self.credit_rent_release(payment)
        self.assertEqual(self.wallet_balance(wallet), 1_000_000_00)
        again = self.credit_rent_release(payment)
        self.assertEqual(entry.id, again.id)
        self.assertEqual(self.WalletLedgerEntry.objects.filter(wallet=wallet).count(), 1)


class PlacesApiTests(APITestCase):
    def test_autocomplete_lists_nigerian_places_and_details_fill_the_city(self):
        import json
        from unittest.mock import patch

        from django.test import override_settings

        class FakeResponse:
            def __init__(self, payload):
                self.payload = payload

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return json.dumps(self.payload).encode()

        suggestions = {
            "suggestions": [
                {"placePrediction": {"placeId": "ChIJlekki", "text": {"text": "Lekki Phase 1, Lagos, Nigeria"}}}
            ]
        }
        details = {
            "formattedAddress": "Admiralty Way, Lekki Phase 1, Lagos, Nigeria",
            "location": {"latitude": 6.4474, "longitude": 3.4723},
            "addressComponents": [
                {"longText": "Admiralty Way", "types": ["route"]},
                {"longText": "Lekki Phase 1", "types": ["neighborhood"]},
                {"longText": "Lagos", "types": ["locality"]},
            ],
        }

        def fake_urlopen(request, timeout=8, context=None):
            if request.get_method() == "POST":
                body = json.loads(request.data.decode())
                self.assertEqual(body["includedRegionCodes"], ["ng"])
                self.assertEqual(request.get_header("X-goog-api-key"), "places-test-key")
                return FakeResponse(suggestions)
            return FakeResponse(details)

        with override_settings(GOOGLE_PLACES_API_KEY="places-test-key"):
            with patch("listings.places.urllib.request.urlopen", side_effect=fake_urlopen):
                found = self.client.get("/api/places/autocomplete/?q=lek&session=11111111-1111-1111-1111-111111111111")
                chosen = self.client.get("/api/places/ChIJlekki/?session=11111111-1111-1111-1111-111111111111")
        self.assertEqual(found.status_code, 200, found.content)
        self.assertEqual(found.data[0]["label"], "Lekki Phase 1, Lagos, Nigeria")
        self.assertEqual(chosen.status_code, 200, chosen.content)
        self.assertEqual(chosen.data["location_text"], "Admiralty Way")
        self.assertEqual(chosen.data["city"], "Lagos")
        self.assertEqual(chosen.data["area"], "Lekki Phase 1")
        self.assertEqual(chosen.data["lat"], 6.4474)
        from listings.places import parse_place

        abuja = parse_place(
            {
                "formattedAddress": "3 Maitama Sule St, Asokoro, Federal Capital Territory, Nigeria",
                "addressComponents": [
                    {"longText": "3", "types": ["street_number"]},
                    {"longText": "Maitama Sule Street", "types": ["route"]},
                    {"longText": "Asokoro", "types": ["neighborhood"]},
                    {"longText": "Federal Capital Territory", "types": ["administrative_area_level_1"]},
                ],
                "location": {"latitude": 9.08, "longitude": 7.49},
            }
        )
        self.assertEqual(abuja["city"], "Abuja")
        self.assertEqual(abuja["location_text"], "3 Maitama Sule Street")

    def test_autocomplete_without_a_key_explains_what_is_missing(self):
        from django.test import override_settings

        with override_settings(GOOGLE_PLACES_API_KEY=""):
            response = self.client.get("/api/places/autocomplete/?q=lekki")
        self.assertEqual(response.status_code, 503)
