import uuid
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.db.models.functions import Lower


class PrivateStorage(FileSystemStorage):
    """ID documents stay out of public /media and follow the current private root."""

    def __init__(self):
        super().__init__(base_url="/private-not-served/")

    @property
    def location(self):
        root = Path(settings.PRIVATE_MEDIA_ROOT)
        root.mkdir(parents=True, exist_ok=True)
        return str(root)

    def url(self, name):
        raise ValueError("ID documents are only available through an authenticated download")


class User(AbstractUser):
    class Role(models.TextChoices):
        TENANT = "tenant", "Tenant"
        LANDLORD = "landlord", "Landlord"
        ADMIN = "admin", "Admin"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.TENANT)
    created_at = models.DateTimeField(auto_now_add=True)

    REQUIRED_FIELDS = ["email", "full_name", "phone"]

    class Meta:
        constraints = [
            models.UniqueConstraint(Lower("username"), name="user_username_ci_unique"),
            models.UniqueConstraint(
                Lower("email"),
                condition=~models.Q(email=""),
                name="user_email_ci_unique",
            ),
            models.UniqueConstraint(fields=["phone"], name="user_phone_unique"),
        ]

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        if self.username:
            self.username = self.username.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.username


class LandlordProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="landlord_profile", primary_key=True)
    date_of_birth = models.DateField(null=True, blank=True)
    id_document = models.FileField(storage=PrivateStorage(), upload_to="ids/", blank=True)
    bank_account_name = models.CharField(max_length=120, blank=True)
    bank_code = models.CharField(max_length=20, blank=True)
    account_number_last4 = models.CharField(max_length=4, blank=True)
    paystack_recipient_code = models.CharField(max_length=64, blank=True)
    verified = models.BooleanField(default=False)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} landlord profile"

    @property
    def verification_state(self):
        if self.verified:
            return "verified"
        if self.rejection_reason:
            return "rejected"
        if not (self.date_of_birth and self.id_document and self.bank_code and self.account_number_last4):
            return "incomplete"
        return "pending"
