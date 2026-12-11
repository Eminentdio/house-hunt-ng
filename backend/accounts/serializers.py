import re
from datetime import date

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .banks import BANK_CODES
from .models import LandlordProfile, User

USERNAME_RE = re.compile(r"[A-Za-z0-9_]{3,20}")


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "full_name", "email", "phone", "role", "created_at")
        read_only_fields = fields


class UsernameTokenSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        from rest_framework.exceptions import AuthenticationFailed

        username = (attrs.get(self.username_field) or "").strip()
        try:
            user = User.objects.get(username__iexact=username)
        except User.DoesNotExist:
            raise AuthenticationFailed("Invalid username or password")
        attrs[self.username_field] = user.get_username()
        try:
            return super().validate(attrs)
        except AuthenticationFailed:
            raise AuthenticationFailed("Invalid username or password")


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)
    full_name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20)
    role = serializers.ChoiceField(choices=["tenant", "landlord"])

    def validate_username(self, value):
        value = value.strip()
        if not USERNAME_RE.fullmatch(value):
            raise serializers.ValidationError(
                "Username must be 3-20 characters: letters, numbers or underscore only"
            )
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Username already taken")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Email already registered")
        return value

    def validate_full_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Enter your full name")
        return value

    def validate_phone(self, value):
        value = re.sub(r"\s+", " ", value).strip()
        digits = re.sub(r"\D", "", value)
        if len(digits) < 10 or len(digits) > 15:
            raise serializers.ValidationError("Enter a valid phone number")
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError("Phone number already registered")
        return value

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data.pop("role")
        password = validated_data.pop("password")
        user = User(role=role, **validated_data)
        user.set_password(password)
        user.save()
        if role == User.Role.LANDLORD:
            LandlordProfile.objects.create(user=user)
        return user


class LandlordProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.UUIDField(source="user.id", read_only=True)
    has_id_document = serializers.SerializerMethodField()
    verification_state = serializers.CharField(read_only=True)
    account_number = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = LandlordProfile
        fields = (
            "user_id",
            "date_of_birth",
            "has_id_document",
            "bank_account_name",
            "bank_code",
            "account_number_last4",
            "account_number",
            "verified",
            "rejection_reason",
            "verification_state",
        )
        read_only_fields = (
            "user_id",
            "has_id_document",
            "account_number_last4",
            "verified",
            "rejection_reason",
            "verification_state",
        )

    def get_has_id_document(self, obj):
        return bool(obj.id_document)

    def validate_date_of_birth(self, value):
        if value is None:
            return value
        today = date.today()
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 18:
            raise serializers.ValidationError("You must be at least 18")
        if value > today:
            raise serializers.ValidationError("Date of birth cannot be in the future")
        return value

    def validate_bank_code(self, value):
        if value and value not in BANK_CODES:
            raise serializers.ValidationError("Choose a supported bank")
        return value

    def validate_account_number(self, value):
        if value in (None, ""):
            return ""
        digits = re.sub(r"\s+", "", value)
        if not re.fullmatch(r"\d{10}", digits):
            raise serializers.ValidationError("Enter a 10-digit NUBAN account number")
        return digits

    def update(self, instance, validated_data):
        account_number = validated_data.pop("account_number", None)
        sensitive = False
        if account_number:
            last4 = account_number[-4:]
            if last4 != instance.account_number_last4:
                sensitive = True
            instance.account_number_last4 = last4
        for field in ("date_of_birth", "bank_account_name", "bank_code"):
            if field in validated_data and validated_data[field] != getattr(instance, field):
                sensitive = True
                setattr(instance, field, validated_data[field])
        if instance.verified and sensitive:
            instance.verified = False
            instance.rejection_reason = ""
        instance.save()
        return instance
