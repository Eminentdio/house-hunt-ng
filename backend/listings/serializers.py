from django.utils.text import slugify
from rest_framework import serializers

from .fees import listing_fees
from .models import Category, House, HouseMedia, HouseVideo, Inspection, RenovationUpdate


def category_cover_file(category):
    if category.cover and category.cover.name:
        return category.cover
    media = (
        HouseMedia.objects.filter(
            house__category_id=category.id,
            house__approval_status=House.Approval.APPROVED,
            house__is_available=True,
            kind=HouseMedia.Kind.PHOTO,
        )
        .order_by("sort_order", "id")
        .only("image")
        .first()
    )
    return media.image if media else None


def _absolute(context, file_field):
    if not file_field:
        return None
    request = context.get("request")
    url = file_field.url
    if request is None:
        return url
    return request.build_absolute_uri(url)


class CategorySerializer(serializers.ModelSerializer):
    cover_image_url = serializers.SerializerMethodField()
    house_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "cover_image_url", "house_count", "is_active")

    def get_cover_image_url(self, obj):
        return _absolute(self.context, category_cover_file(obj))

    def get_house_count(self, obj):
        return getattr(obj, "house_count", 0)


class CategoryWriteSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Category
        fields = ("name", "slug", "cover", "is_active")

    def validate(self, attrs):
        if self.instance is not None and "name" not in attrs and "slug" not in attrs:
            return attrs
        name = attrs.get("name") or (self.instance.name if self.instance else "")
        slug = (attrs.get("slug") or "").strip() or slugify(name)
        if not slug:
            raise serializers.ValidationError({"slug": "Enter a name that can become a slug"})
        taken = Category.objects.filter(slug=slug)
        if self.instance:
            taken = taken.exclude(pk=self.instance.pk)
        if taken.exists():
            raise serializers.ValidationError({"slug": "A category with this slug already exists"})
        attrs["slug"] = slug
        return attrs


class HouseMediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = HouseMedia
        fields = ("id", "kind", "room_label", "url", "sort_order")

    def get_url(self, obj):
        return _absolute(self.context, obj.image)


class HouseVideoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = HouseVideo
        fields = ("id", "area_label", "duration_sec", "size_bytes", "status", "url", "sort_order")

    def get_url(self, obj):
        return _absolute(self.context, obj.file)


class RenovationSerializer(serializers.ModelSerializer):
    percent_complete = serializers.IntegerField(min_value=0, max_value=100)

    class Meta:
        model = RenovationUpdate
        fields = ("id", "area", "area_label", "percent_complete", "note", "created_at")
        read_only_fields = ("id", "created_at")


class HouseSerializer(serializers.ModelSerializer):
    landlord_id = serializers.UUIDField(source="landlord.id", read_only=True)
    landlord_name = serializers.CharField(source="landlord.full_name", read_only=True)
    landlord_phone = serializers.SerializerMethodField()
    landlord_verified = serializers.SerializerMethodField()
    category_id = serializers.UUIDField(source="category.id", read_only=True)
    category = CategorySerializer(read_only=True)
    fee_rate = serializers.SerializerMethodField()
    fee_kobo = serializers.SerializerMethodField()
    total_kobo = serializers.SerializerMethodField()
    agreement_fee_kobo = serializers.IntegerField(read_only=True)
    legal_fee_kobo = serializers.IntegerField(read_only=True)
    caution_fee_kobo = serializers.IntegerField(read_only=True)
    service_charge_kobo = serializers.IntegerField(read_only=True)
    move_in_total_kobo = serializers.SerializerMethodField()
    platform_verified = serializers.SerializerMethodField()
    verification_checks = serializers.SerializerMethodField()
    inspection_count = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    videos = serializers.SerializerMethodField()
    renovations = RenovationSerializer(many=True, read_only=True)
    saved = serializers.SerializerMethodField()

    class Meta:
        model = House
        fields = (
            "id",
            "landlord_id",
            "landlord_name",
            "landlord_phone",
            "landlord_verified",
            "title",
            "description",
            "house_type",
            "category_id",
            "category",
            "location_text",
            "city",
            "lat",
            "lng",
            "vacant_space",
            "house_status",
            "annual_rent_kobo",
            "agreement_fee_kobo",
            "legal_fee_kobo",
            "caution_fee_kobo",
            "service_charge_kobo",
            "fee_rate",
            "fee_kobo",
            "total_kobo",
            "move_in_total_kobo",
            "platform_verified",
            "verification_checks",
            "inspection_count",
            "tenancy_period_months",
            "is_available",
            "approval_status",
            "rejection_reason",
            "created_at",
            "media",
            "videos",
            "renovations",
            "saved",
        )

    def _breakdown(self, obj):
        rate = self.context.get("fee_rate")
        return listing_fees(obj, rate)

    def get_fee_rate(self, obj):
        return str(self._breakdown(obj)["fee_rate"])

    def get_fee_kobo(self, obj):
        return self._breakdown(obj)["platform_fee_kobo"]

    def get_total_kobo(self, obj):
        return self._breakdown(obj)["move_in_total_kobo"]

    def get_move_in_total_kobo(self, obj):
        return self._breakdown(obj)["move_in_total_kobo"]

    def get_platform_verified(self, obj):
        return (
            obj.approval_status == House.Approval.APPROVED
            and obj.verification_identity_at is not None
            and obj.verification_physical_at is not None
            and obj.verification_location_at is not None
        )

    def get_verification_checks(self, obj):
        return {
            "identity_confirmed_at": obj.verification_identity_at,
            "physical_inspected_at": obj.verification_physical_at,
            "location_confirmed_at": obj.verification_location_at,
        }

    def get_inspection_count(self, obj):
        return getattr(obj, "inspection_count", None) or obj.inspections.count()

    def get_landlord_verified(self, obj):
        profile = getattr(obj.landlord, "landlord_profile", None)
        return bool(profile and profile.verified)

    def get_landlord_phone(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if user and user.is_authenticated and user.role == "admin":
            return obj.landlord.phone
        return None

    def get_media(self, obj):
        return HouseMediaSerializer(obj.media.all(), many=True, context=self.context).data

    def get_videos(self, obj):
        videos = list(obj.videos.all())
        if not self.context.get("show_all_media"):
            videos = [video for video in videos if video.status == HouseVideo.Status.APPROVED]
        return HouseVideoSerializer(videos, many=True, context=self.context).data

    def get_saved(self, obj):
        return obj.id in self.context.get("saved_ids", set())


class HouseWriteSerializer(serializers.ModelSerializer):
    rent_naira = serializers.IntegerField(min_value=10_000, max_value=1_000_000_000, required=False)
    agreement_fee_naira = serializers.IntegerField(min_value=0, max_value=1_000_000_000, required=False, default=0)
    legal_fee_naira = serializers.IntegerField(min_value=0, max_value=1_000_000_000, required=False, default=0)
    caution_fee_naira = serializers.IntegerField(min_value=0, max_value=1_000_000_000, required=False, default=0)
    service_charge_naira = serializers.IntegerField(min_value=0, max_value=1_000_000_000, required=False, default=0)
    category_id = serializers.PrimaryKeyRelatedField(source="category", queryset=Category.objects.all())

    class Meta:
        model = House
        fields = (
            "title",
            "description",
            "category_id",
            "location_text",
            "city",
            "lat",
            "lng",
            "vacant_space",
            "house_status",
            "rent_naira",
            "agreement_fee_naira",
            "legal_fee_naira",
            "caution_fee_naira",
            "service_charge_naira",
            "tenancy_period_months",
            "is_available",
        )
        extra_kwargs = {
            "lat": {"required": False, "allow_null": True},
            "lng": {"required": False, "allow_null": True},
            "title": {"max_length": 100},
        }

    def validate_title(self, value):
        value = value.strip()
        if len(value) < 5:
            raise serializers.ValidationError("At least 5 characters")
        return value

    def validate_description(self, value):
        value = value.strip()
        if len(value) < 20:
            raise serializers.ValidationError("Describe the property (at least 20 characters)")
        if len(value) > 2000:
            raise serializers.ValidationError("Keep the description under 2000 characters")
        return value

    def validate_location_text(self, value):
        value = value.strip()
        if len(value) < 5:
            raise serializers.ValidationError("Enter the street and area")
        return value

    def validate_city(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Enter the city")
        return value

    def validate_vacant_space(self, value):
        if value > 1000:
            raise serializers.ValidationError("Enter a realistic number of vacant spaces")
        return value

    def validate_tenancy_period_months(self, value):
        if value < 1 or value > 60:
            raise serializers.ValidationError("Tenancy must be between 1 and 60 months")
        return value

    def validate(self, attrs):
        if self.instance is None and "rent_naira" not in attrs:
            raise serializers.ValidationError({"rent_naira": "Enter the yearly rent"})
        for key in ("agreement_fee_naira", "legal_fee_naira", "caution_fee_naira", "service_charge_naira"):
            if self.instance is None and key not in attrs:
                attrs[key] = 0
        for key in ("lat", "lng"):
            if attrs.get(key) is not None:
                limit = 90 if key == "lat" else 180
                if attrs[key] < -limit or attrs[key] > limit:
                    raise serializers.ValidationError({key: f"Must be between -{limit} and {limit}"})
                attrs[key] = round(float(attrs[key]), 6)
        return attrs

    def _apply_fee_naira(self, validated_data):
        rent = validated_data.pop("rent_naira")
        validated_data["annual_rent_kobo"] = rent * 100
        for src, dest in (
            ("agreement_fee_naira", "agreement_fee_kobo"),
            ("legal_fee_naira", "legal_fee_kobo"),
            ("caution_fee_naira", "caution_fee_kobo"),
            ("service_charge_naira", "service_charge_kobo"),
        ):
            if src in validated_data:
                validated_data[dest] = validated_data.pop(src) * 100
        return validated_data

    def create(self, validated_data):
        validated_data = self._apply_fee_naira(validated_data)
        category = validated_data["category"]
        validated_data["house_type"] = category.slug
        validated_data["approval_status"] = House.Approval.DRAFT
        return House.objects.create(**validated_data)

    def update(self, instance, validated_data):
        if "rent_naira" in validated_data:
            validated_data = self._apply_fee_naira(validated_data)
        else:
            for src, dest in (
                ("agreement_fee_naira", "agreement_fee_kobo"),
                ("legal_fee_naira", "legal_fee_kobo"),
                ("caution_fee_naira", "caution_fee_kobo"),
                ("service_charge_naira", "service_charge_kobo"),
            ):
                if src in validated_data:
                    validated_data[dest] = validated_data.pop(src) * 100
        category = validated_data.get("category")
        if category is not None:
            instance.house_type = category.slug
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance


class InspectionSerializer(serializers.ModelSerializer):
    house_id = serializers.UUIDField(read_only=True)
    tenant_id = serializers.UUIDField(read_only=True)
    house_title = serializers.CharField(source="house.title", read_only=True)
    house_city = serializers.CharField(source="house.city", read_only=True)
    tenant_name = serializers.CharField(source="tenant.full_name", read_only=True)

    class Meta:
        model = Inspection
        fields = (
            "id",
            "house_id",
            "house_title",
            "house_city",
            "tenant_id",
            "tenant_name",
            "requested_at",
            "scheduled_at",
            "status",
        )


class InspectionUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Inspection.Status.choices, required=False)
    scheduled_at = serializers.DateTimeField(required=False, allow_null=True)
