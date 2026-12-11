import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q


class PlatformSetting(models.Model):
    key = models.CharField(primary_key=True, max_length=64)
    value = models.TextField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "app_config"

    def __str__(self):
        return self.key

    @classmethod
    def get_value(cls, key, default=None):
        row = cls.objects.filter(pk=key).only("value").first()
        return row.value if row else default


class Category(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=80, unique=True)
    cover = models.ImageField(upload_to="categories/", blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class House(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        RENTED = "rented", "Rented"
        UNDER_RENOVATION = "under_renovation", "Under renovation"

    class Approval(models.TextChoices):
        DRAFT = "draft", "Draft"
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    TRACKED_FIELDS = (
        "annual_rent_kobo",
        "agreement_fee_kobo",
        "legal_fee_kobo",
        "caution_fee_kobo",
        "service_charge_kobo",
        "location_text",
        "city",
        "category_id",
        "lat",
        "lng",
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="houses")
    title = models.CharField(max_length=100)
    description = models.TextField()
    house_type = models.CharField(max_length=80)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="houses")
    location_text = models.CharField(max_length=150)
    city = models.CharField(max_length=60)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    vacant_space = models.PositiveIntegerField(default=1)
    house_status = models.CharField(max_length=32, choices=Status.choices, default=Status.AVAILABLE)
    annual_rent_kobo = models.BigIntegerField()
    agreement_fee_kobo = models.BigIntegerField(default=0)
    legal_fee_kobo = models.BigIntegerField(default=0)
    caution_fee_kobo = models.BigIntegerField(default=0)
    service_charge_kobo = models.BigIntegerField(default=0)
    tenancy_period_months = models.PositiveIntegerField(default=12)
    is_available = models.BooleanField(default=True)
    approval_status = models.CharField(max_length=20, choices=Approval.choices, default=Approval.DRAFT)
    rejection_reason = models.TextField(blank=True)
    verification_identity_at = models.DateTimeField(null=True, blank=True)
    verification_physical_at = models.DateTimeField(null=True, blank=True)
    verification_location_at = models.DateTimeField(null=True, blank=True)
    verification_inspector = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_houses",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(check=Q(annual_rent_kobo__gte=0), name="house_rent_nonneg"),
            models.CheckConstraint(
                check=Q(tenancy_period_months__gte=1, tenancy_period_months__lte=60),
                name="house_tenancy_range",
            ),
        ]
        indexes = [
            models.Index(fields=["approval_status", "is_available"]),
            models.Index(fields=["city"]),
        ]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.lat is not None:
            self.lat = round(float(self.lat), 6)
        if self.lng is not None:
            self.lng = round(float(self.lng), 6)
        if not self._state.adding and self.approval_status == self.Approval.APPROVED:
            previous = House.objects.filter(pk=self.pk).values(*self.TRACKED_FIELDS).first()
            if previous and any(not _same(previous[field], getattr(self, field)) for field in self.TRACKED_FIELDS):
                self.approval_status = self.Approval.PENDING
                self.rejection_reason = ""
        super().save(*args, **kwargs)


def _same(left, right):
    if isinstance(left, float) or isinstance(right, float):
        if left is None or right is None:
            return left is None and right is None
        return round(float(left), 6) == round(float(right), 6)
    return left == right


class HouseMedia(models.Model):
    class Kind(models.TextChoices):
        PHOTO = "photo", "Photo"
        TOUR360 = "tour360", "360 tour"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="media")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    room_label = models.CharField(max_length=80)
    image = models.ImageField(upload_to="houses/photos/")
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "created_at"]

    def __str__(self):
        return f"{self.kind} · {self.room_label}"


class HouseVideo(models.Model):
    class Status(models.TextChoices):
        PROCESSING = "processing", "Processing"
        PENDING_REVIEW = "pending_review", "Pending review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="videos")
    area_label = models.CharField(max_length=80)
    duration_sec = models.PositiveIntegerField(null=True, blank=True)
    size_bytes = models.BigIntegerField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING_REVIEW)
    file = models.FileField(upload_to="houses/videos/", blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "created_at"]

    def __str__(self):
        return self.area_label


class Inspection(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SCHEDULED = "scheduled", "Scheduled"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="inspections")
    tenant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="inspections")
    requested_at = models.DateTimeField(auto_now_add=True)
    scheduled_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-requested_at"]

    def __str__(self):
        return f"{self.tenant} → {self.house}"


class SavedHouse(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_houses")
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "house"], name="saved_house_unique"),
        ]
        ordering = ["-created_at"]


class Agreement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="agreements")
    tenant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="agreements")
    terms_snapshot = models.TextField()
    tenant_signed_name = models.CharField(max_length=120, blank=True)
    signed_at = models.DateTimeField(null=True, blank=True)
    pdf = models.FileField(upload_to="agreements/", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Agreement {self.id}"


class Payment(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        HELD = "held", "Held"
        RELEASED = "released", "Released"
        REFUNDED = "refunded", "Refunded"
        FAILED = "failed", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="payments")
    rent_kobo = models.BigIntegerField()
    fee_kobo = models.BigIntegerField()
    total_kobo = models.BigIntegerField()
    fee_rate = models.DecimalField(max_digits=5, decimal_places=4)
    paystack_reference = models.CharField(max_length=120, blank=True)
    bachs_checkout_id = models.CharField(max_length=80, blank=True)
    bachs_charge_id = models.CharField(max_length=80, blank=True)
    checkout_url = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    paid_at = models.DateTimeField(null=True, blank=True)
    escrow_released_at = models.DateTimeField(null=True, blank=True)
    payout_reference = models.CharField(max_length=120, blank=True)
    receipt_pdf = models.FileField(upload_to="receipts/", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(check=Q(rent_kobo__gte=0), name="payment_rent_nonneg"),
            models.CheckConstraint(check=Q(fee_kobo__gte=0), name="payment_fee_nonneg"),
            models.CheckConstraint(check=Q(total_kobo__gte=0), name="payment_total_nonneg"),
        ]


class RenovationUpdate(models.Model):
    class Area(models.TextChoices):
        HOUSE = "house", "House"
        ROOM = "room", "Room"
        APARTMENT = "apartment", "Apartment"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="renovations")
    area = models.CharField(max_length=20, choices=Area.choices)
    area_label = models.CharField(max_length=80)
    percent_complete = models.PositiveIntegerField()
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                check=Q(percent_complete__gte=0, percent_complete__lte=100),
                name="renovation_percent_range",
            ),
        ]


class WebhookEvent(models.Model):
    id = models.CharField(primary_key=True, max_length=80)
    event_type = models.CharField(max_length=80)
    payload = models.JSONField(default=dict, blank=True)
    processed = models.BooleanField(default=False)
    received_at = models.DateTimeField(auto_now_add=True)


class LandlordWallet(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="landlord_wallet")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Wallet {self.user.username}"


class WalletLedgerEntry(models.Model):
    class EntryType(models.TextChoices):
        CREDIT = "credit", "Credit"
        DEBIT = "debit", "Debit"

    class Kind(models.TextChoices):
        RENT_RELEASE = "rent_release", "Rent release"
        WITHDRAWAL = "withdrawal", "Withdrawal"
        WITHDRAWAL_REVERSAL = "withdrawal_reversal", "Withdrawal reversal"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    wallet = models.ForeignKey(LandlordWallet, on_delete=models.CASCADE, related_name="ledger_entries")
    entry_type = models.CharField(max_length=10, choices=EntryType.choices)
    amount_kobo = models.BigIntegerField()
    balance_after_kobo = models.BigIntegerField()
    kind = models.CharField(max_length=40, choices=Kind.choices)
    idempotency_key = models.CharField(max_length=120, unique=True)
    payment = models.ForeignKey("Payment", on_delete=models.SET_NULL, null=True, blank=True, related_name="ledger_entries")
    withdrawal = models.ForeignKey(
        "WithdrawalRequest", on_delete=models.SET_NULL, null=True, blank=True, related_name="ledger_entries"
    )
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["wallet", "-created_at"])]


class WithdrawalRequest(models.Model):
    class Status(models.TextChoices):
        PENDING_ADMIN = "pending_admin", "Pending admin"
        PROCESSING = "processing", "Processing"
        PAID = "paid", "Paid"
        REJECTED = "rejected", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    wallet = models.ForeignKey(LandlordWallet, on_delete=models.CASCADE, related_name="withdrawals")
    amount_kobo = models.BigIntegerField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING_ADMIN)
    admin_note = models.TextField(blank=True)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="processed_withdrawals",
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class WithdrawalOtpChallenge(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="withdrawal_otps")
    amount_kobo = models.BigIntegerField()
    otp_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class PropertyMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    house = models.ForeignKey(House, on_delete=models.CASCADE, related_name="messages")
    tenant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="property_messages")
    body = models.TextField()
    sender_role = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class AdminActionLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="admin_actions")
    action = models.CharField(max_length=80)
    target_type = models.CharField(max_length=40)
    target_id = models.CharField(max_length=64)
    detail = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class NotificationLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        null=True,
        blank=True,
    )
    type = models.CharField(max_length=80)
    subject = models.CharField(max_length=200)
    sent_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
