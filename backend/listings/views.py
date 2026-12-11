from PIL import Image, UnidentifiedImageError
from django.db import transaction
from django.db.models import Count, ProtectedError, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as drf_serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.banks import NIGERIAN_BANKS
from accounts.models import LandlordProfile, User
from accounts.serializers import LandlordProfileSerializer

from .fees import fee_rate
from .places import PlacesError, autocomplete, place_details
from .models import (
    AdminActionLog,
    Category,
    House,
    HouseMedia,
    HouseVideo,
    Inspection,
    PlatformSetting,
    PropertyMessage,
    RenovationUpdate,
    SavedHouse,
)
from .permissions import IsAdminRole, IsLandlordRole
from .serializers import (
    CategorySerializer,
    CategoryWriteSerializer,
    HouseMediaSerializer,
    HouseSerializer,
    HouseVideoSerializer,
    HouseWriteSerializer,
    InspectionSerializer,
    InspectionUpdateSerializer,
    RenovationSerializer,
)

MAX_PHOTOS = 20
MAX_PHOTO_BYTES = 8 * 1024 * 1024


class HousePagination(PageNumberPagination):
    page_size = 24
    page_size_query_param = "page_size"
    max_page_size = 100


def house_queryset():
    return (
        House.objects.select_related("category", "landlord", "landlord__landlord_profile")
        .prefetch_related("media", "videos", "renovations")
        .order_by("-created_at")
    )


def public_houses():
    return house_queryset().filter(approval_status=House.Approval.APPROVED, is_available=True)


def category_queryset(*, public_only=False):
    qs = Category.objects.all()
    if public_only:
        qs = qs.filter(is_active=True)
    return qs.annotate(
        house_count=Count(
            "houses",
            filter=Q(houses__approval_status=House.Approval.APPROVED, houses__is_available=True),
        )
    ).order_by("name")


def saved_ids_for(user, houses):
    if not getattr(user, "is_authenticated", False):
        return set()
    ids = [house.id for house in houses]
    if not ids:
        return set()
    return set(SavedHouse.objects.filter(user=user, house_id__in=ids).values_list("house_id", flat=True))


def serialize_houses(houses, request, show_all_media=False):
    return HouseSerializer(
        houses,
        many=True,
        context={
            "request": request,
            "fee_rate": fee_rate(),
            "saved_ids": saved_ids_for(request.user, houses),
            "show_all_media": show_all_media,
        },
    ).data


def serialize_house(house, request, show_all_media=False):
    return serialize_houses([house], request, show_all_media=show_all_media)[0]


def can_manage(user, house):
    return user.is_authenticated and (user.role == User.Role.ADMIN or house.landlord_id == user.id)


def owned_house(request, house_id):
    house = get_object_or_404(house_queryset(), pk=house_id)
    if not can_manage(request.user, house):
        raise PermissionDenied("This listing belongs to another landlord")
    return house


def apply_house_filters(qs, params):
    category = (params.get("category") or "").strip()
    city = (params.get("city") or "").strip()
    query = (params.get("q") or "").strip()
    if category:
        qs = qs.filter(category__slug=category)
    if city:
        qs = qs.filter(city__icontains=city)
    if query:
        qs = qs.filter(
            Q(title__icontains=query)
            | Q(location_text__icontains=query)
            | Q(description__icontains=query)
            | Q(city__icontains=query)
            | Q(category__name__icontains=query)
        )
    state = (params.get("state") or "").strip()
    if state:
        qs = qs.filter(city__icontains=state)
    university = (params.get("university") or "").strip()
    if university:
        qs = qs.filter(
            Q(description__icontains=university)
            | Q(location_text__icontains=university)
            | Q(city__icontains=university)
        )
    try:
        rent_min = int(params.get("rent_min_kobo") or 0)
        if rent_min > 0:
            qs = qs.filter(annual_rent_kobo__gte=rent_min)
    except ValueError:
        pass
    try:
        rent_max = int(params.get("rent_max_kobo") or 0)
        if rent_max > 0:
            qs = qs.filter(annual_rent_kobo__lte=rent_max)
    except ValueError:
        pass
    return qs


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        from django.db import connection

        connection.ensure_connection()
        return Response({"ok": True, "service": "househunt"})


class BankListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(NIGERIAN_BANKS)


class ConfigView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "fee_rate": str(fee_rate()),
                "max_videos": int(PlatformSetting.get_value("max_videos", "3")),
                "max_video_seconds": int(PlatformSetting.get_value("max_video_seconds", "180")),
                "max_video_size_mb": int(PlatformSetting.get_value("max_video_size_mb", "150")),
            }
        )


class CategoryListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(CategorySerializer(category_queryset(public_only=True), many=True, context={"request": request}).data)


class CategoryDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        category = get_object_or_404(category_queryset(public_only=True), slug=slug)
        return Response(CategorySerializer(category, context={"request": request}).data)


class HouseListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = apply_house_filters(public_houses(), request.query_params)
        paginator = HousePagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(serialize_houses(page, request))


class HouseDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, house_id):
        house = get_object_or_404(house_queryset(), pk=house_id)
        is_public = house.approval_status == House.Approval.APPROVED and house.is_available
        if not is_public and not can_manage(request.user, house):
            return Response({"detail": "Listing not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(serialize_house(house, request, show_all_media=can_manage(request.user, house)))


class MyHouseListView(APIView):
    permission_classes = [IsLandlordRole]

    def get(self, request):
        qs = (
            house_queryset()
            .filter(landlord=request.user)
            .annotate(inspection_count=Count("inspections", distinct=True))
        )
        return Response(serialize_houses(qs, request, show_all_media=True))

    def post(self, request):
        serializer = HouseWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        house = serializer.save(landlord=request.user)
        house = house_queryset().get(pk=house.pk)
        return Response(serialize_house(house, request, show_all_media=True), status=status.HTTP_201_CREATED)


class MyHouseDetailView(APIView):
    permission_classes = [IsLandlordRole]

    def get(self, request, house_id):
        house = owned_house(request, house_id)
        return Response(serialize_house(house, request, show_all_media=True))

    def patch(self, request, house_id):
        house = owned_house(request, house_id)
        serializer = HouseWriteSerializer(house, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        house = house_queryset().get(pk=house.pk)
        return Response(serialize_house(house, request, show_all_media=True))

    def delete(self, request, house_id):
        house = owned_house(request, house_id)
        house.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ResubmitHouseView(APIView):
    permission_classes = [IsLandlordRole]

    def post(self, request, house_id):
        house = owned_house(request, house_id)
        if house.approval_status != House.Approval.REJECTED:
            return Response({"detail": "Only a rejected listing can be resubmitted"}, status=status.HTTP_400_BAD_REQUEST)
        house.approval_status = House.Approval.PENDING
        house.rejection_reason = ""
        house.save()
        house = house_queryset().get(pk=house.pk)
        return Response(serialize_house(house, request, show_all_media=True))


class SubmitHouseView(APIView):
    permission_classes = [IsLandlordRole]

    def post(self, request, house_id):
        house = owned_house(request, house_id)
        if house.approval_status not in (House.Approval.DRAFT, House.Approval.REJECTED):
            return Response({"detail": "Only a draft or rejected listing can be submitted"}, status=400)
        profile = getattr(request.user, "landlord_profile", None)
        if profile is None or not profile.verified:
            return Response({"detail": "You must be a verified landlord before submitting a listing"}, status=400)
        for field in (
            "annual_rent_kobo",
            "agreement_fee_kobo",
            "legal_fee_kobo",
            "caution_fee_kobo",
            "service_charge_kobo",
        ):
            if getattr(house, field, None) is None:
                return Response({field: "Complete every fee field (use ₦0 where none applies)"}, status=400)
        house.approval_status = House.Approval.PENDING
        house.rejection_reason = ""
        house.save()
        from .notifications import send_user_email

        send_user_email(
            request.user,
            type_key="listing_submitted",
            subject="HouseHunt NG — listing submitted",
            body=f"Your listing “{house.title}” is pending verification.",
        )
        return Response(serialize_house(house_queryset().get(pk=house.pk), request, show_all_media=True))


class HouseMediaView(APIView):
    permission_classes = [IsLandlordRole]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, house_id):
        house = owned_house(request, house_id)
        if house.media.count() >= MAX_PHOTOS:
            return Response({"detail": f"Maximum of {MAX_PHOTOS} photos per house"}, status=status.HTTP_400_BAD_REQUEST)
        upload = request.FILES.get("file")
        room_label = (request.data.get("room_label") or "").strip()
        kind = request.data.get("kind") or HouseMedia.Kind.PHOTO
        if upload is None:
            return Response({"file": "Choose a photo"}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_PHOTO_BYTES:
            return Response({"file": "Photo must be 8 MB or smaller"}, status=status.HTTP_400_BAD_REQUEST)
        if kind not in HouseMedia.Kind.values:
            return Response({"kind": "Choose photo or tour360"}, status=status.HTTP_400_BAD_REQUEST)
        if len(room_label) < 2:
            return Response({"room_label": "Name the room or area"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            with Image.open(upload) as probe:
                probe.verify()
            upload.seek(0)
        except (UnidentifiedImageError, OSError):
            return Response({"file": "Upload a valid JPEG, PNG or WEBP image"}, status=status.HTTP_400_BAD_REQUEST)
        media = HouseMedia(
            house=house,
            kind=kind,
            room_label=room_label,
            sort_order=house.media.count(),
            image=upload,
        )
        media.save()
        return Response(HouseMediaSerializer(media, context={"request": request}).data, status=status.HTTP_201_CREATED)


class HouseMediaDetailView(APIView):
    permission_classes = [IsLandlordRole]

    def delete(self, request, house_id, media_id):
        house = owned_house(request, house_id)
        media = get_object_or_404(house.media, pk=media_id)
        media.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class HouseVideoView(APIView):
    permission_classes = [IsLandlordRole]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, house_id):
        house = owned_house(request, house_id)
        upload = request.FILES.get("file")
        area_label = (request.data.get("area_label") or "").strip()
        if upload is None:
            return Response({"file": "Choose a video"}, status=status.HTTP_400_BAD_REQUEST)
        content_type = getattr(upload, "content_type", "") or ""
        if content_type and not content_type.startswith("video/"):
            return Response({"file": "Upload a video file"}, status=status.HTTP_400_BAD_REQUEST)
        max_mb = int(PlatformSetting.get_value("max_video_size_mb", "150"))
        if upload.size > max_mb * 1024 * 1024:
            return Response({"file": f"Video must be {max_mb} MB or smaller"}, status=status.HTTP_400_BAD_REQUEST)
        if len(area_label) < 2:
            return Response({"area_label": "Name the area in this video"}, status=status.HTTP_400_BAD_REQUEST)
        duration = request.data.get("duration_sec") or None
        if duration not in (None, ""):
            try:
                duration = int(duration)
            except (TypeError, ValueError):
                return Response({"duration_sec": "Duration must be a number of seconds"}, status=status.HTTP_400_BAD_REQUEST)
            max_sec = int(PlatformSetting.get_value("max_video_seconds", "180"))
            if duration > max_sec:
                return Response(
                    {"duration_sec": f"Videos must be {max_sec // 60} minutes or shorter"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            duration = None
        max_videos = int(PlatformSetting.get_value("max_videos", "3"))
        with transaction.atomic():
            locked = House.objects.select_for_update().get(pk=house.pk)
            if locked.videos.count() >= max_videos:
                return Response(
                    {"detail": f"Maximum of {max_videos} videos allowed per house"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            video = HouseVideo.objects.create(
                house=locked,
                area_label=area_label,
                duration_sec=duration,
                size_bytes=upload.size,
                status=HouseVideo.Status.PENDING_REVIEW,
                file=upload,
                sort_order=locked.videos.count(),
            )
        return Response(HouseVideoSerializer(video, context={"request": request}).data, status=status.HTTP_201_CREATED)


class HouseVideoDetailView(APIView):
    permission_classes = [IsLandlordRole]

    def delete(self, request, house_id, video_id):
        house = owned_house(request, house_id)
        video = get_object_or_404(house.videos, pk=video_id)
        video.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RenovationListView(APIView):
    permission_classes = [IsLandlordRole]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def post(self, request, house_id):
        house = owned_house(request, house_id)
        serializer = RenovationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(house=house)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class InspectionRequestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, house_id):
        if request.user.role != User.Role.TENANT:
            return Response({"detail": "Only tenants can request an inspection"}, status=status.HTTP_403_FORBIDDEN)
        house = get_object_or_404(public_houses(), pk=house_id)
        exists = Inspection.objects.filter(house=house, tenant=request.user, status=Inspection.Status.PENDING).exists()
        if exists:
            return Response({"detail": "You already have a pending inspection for this house"}, status=status.HTTP_400_BAD_REQUEST)
        preferred = request.data.get("preferred_at") or request.data.get("scheduled_at")
        scheduled_at = None
        if preferred:
            parsed = drf_serializers.DateTimeField().to_internal_value(preferred)
            scheduled_at = parsed
        inspection = Inspection.objects.create(house=house, tenant=request.user, scheduled_at=scheduled_at)
        landlord = house.landlord
        from .notifications import send_user_email

        send_user_email(
            landlord,
            type_key="inspection_requested",
            subject="HouseHunt NG — new inspection request",
            body=f"{request.user.full_name} requested an inspection for {house.title}.",
        )
        return Response(InspectionSerializer(inspection).data, status=status.HTTP_201_CREATED)


class SaveHouseView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, house_id):
        house = get_object_or_404(public_houses(), pk=house_id)
        SavedHouse.objects.get_or_create(user=request.user, house=house)
        return Response({"saved": True})

    def delete(self, request, house_id):
        SavedHouse.objects.filter(user=request.user, house_id=house_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyInspectionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Inspection.objects.select_related("house", "tenant")
        user = request.user
        if user.role == User.Role.ADMIN:
            pass
        elif user.role == User.Role.LANDLORD:
            qs = qs.filter(house__landlord=user)
        else:
            qs = qs.filter(tenant=user)
        return Response(InspectionSerializer(qs, many=True).data)


class InspectionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, inspection_id):
        inspection = get_object_or_404(Inspection.objects.select_related("house", "tenant"), pk=inspection_id)
        user = request.user
        is_landlord = user.role == User.Role.ADMIN or inspection.house.landlord_id == user.id
        is_tenant = inspection.tenant_id == user.id
        serializer = InspectionUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if is_tenant and not is_landlord:
            if data.get("status") != Inspection.Status.CANCELLED:
                return Response({"detail": "You can only cancel an inspection"}, status=status.HTTP_403_FORBIDDEN)
            inspection.status = Inspection.Status.CANCELLED
            inspection.save(update_fields=["status"])
            return Response(InspectionSerializer(inspection).data)
        if not is_landlord:
            raise PermissionDenied
        if "status" in data:
            inspection.status = data["status"]
        if "scheduled_at" in data:
            inspection.scheduled_at = data["scheduled_at"]
        inspection.save()
        return Response(InspectionSerializer(inspection).data)


class MySavedListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        houses = public_houses().filter(saves__user=request.user)
        return Response(serialize_houses(houses, request))


class AdminLandlordListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        profiles = LandlordProfile.objects.select_related("user").order_by("-created_at")
        payload = []
        for profile in profiles:
            row = LandlordProfileSerializer(profile).data
            row.update(
                {
                    "username": profile.user.username,
                    "full_name": profile.user.full_name,
                    "email": profile.user.email,
                    "phone": profile.user.phone,
                }
            )
            payload.append(row)
        return Response(payload)


class AdminLandlordReviewView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, user_id):
        profile = get_object_or_404(LandlordProfile.objects.select_related("user"), user_id=user_id)
        verified = request.data.get("verified")
        reason = (request.data.get("rejection_reason") or "").strip()
        if verified is True:
            if profile.verification_state == "incomplete" and not profile.verified:
                return Response(
                    {"detail": "This landlord has not submitted a complete profile"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            profile.verified = True
            profile.rejection_reason = ""
        elif verified is False:
            if not reason:
                return Response({"rejection_reason": "A reason is required"}, status=status.HTTP_400_BAD_REQUEST)
            profile.verified = False
            profile.rejection_reason = reason
        else:
            return Response({"verified": "Say whether this landlord is verified"}, status=status.HTTP_400_BAD_REQUEST)
        profile.save()
        return Response(LandlordProfileSerializer(profile).data)


class AdminHouseListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = house_queryset()
        approval = (request.query_params.get("approval_status") or "").strip()
        if approval:
            qs = qs.filter(approval_status=approval)
        paginator = HousePagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(serialize_houses(page, request, show_all_media=True))


class AdminHouseReviewView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, house_id):
        house = get_object_or_404(house_queryset(), pk=house_id)
        if house.landlord_id == request.user.id:
            return Response({"detail": "You cannot approve your own listing"}, status=status.HTTP_403_FORBIDDEN)
        decision = request.data.get("approval_status")
        reason = (request.data.get("rejection_reason") or "").strip()
        if decision == House.Approval.APPROVED:
            profile = getattr(house.landlord, "landlord_profile", None)
            if profile is None or not profile.verified:
                return Response(
                    {"detail": "An unverified landlord's listing cannot be approved"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            checks = request.data.get("verification_checks") or {}
            identity = checks.get("identity_confirmed")
            physical = checks.get("physical_inspected")
            location = checks.get("location_confirmed")
            if not (identity and physical and location):
                return Response(
                    {"verification_checks": "Confirm identity, physical inspection and location before approval"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            now = timezone.now()
            house.verification_identity_at = now
            house.verification_physical_at = now
            house.verification_location_at = now
            house.verification_inspector = request.user
            house.approval_status = House.Approval.APPROVED
            house.rejection_reason = ""
        elif decision == House.Approval.REJECTED:
            if not reason:
                return Response({"rejection_reason": "A reason is required"}, status=status.HTTP_400_BAD_REQUEST)
            house.approval_status = House.Approval.REJECTED
            house.rejection_reason = reason
        else:
            return Response({"approval_status": "Choose approved or rejected"}, status=status.HTTP_400_BAD_REQUEST)
        house.save()
        AdminActionLog.objects.create(
            actor=request.user,
            action="house_review",
            target_type="house",
            target_id=str(house.id),
            detail={"approval_status": house.approval_status, "reason": reason},
        )
        from .notifications import send_user_email

        send_user_email(
            house.landlord,
            type_key="listing_review",
            subject="HouseHunt NG — listing update",
            body=f"Your listing “{house.title}” is now {house.approval_status}.",
        )
        house = house_queryset().get(pk=house.pk)
        return Response(serialize_house(house, request, show_all_media=True))


class AdminVideoReviewView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, video_id):
        video = get_object_or_404(HouseVideo.objects.select_related("house__landlord"), pk=video_id)
        if video.house.landlord_id == request.user.id:
            return Response({"detail": "You cannot review your own video"}, status=status.HTTP_403_FORBIDDEN)
        decision = request.data.get("status")
        if decision not in (HouseVideo.Status.APPROVED, HouseVideo.Status.REJECTED):
            return Response({"status": "Choose approved or rejected"}, status=status.HTTP_400_BAD_REQUEST)
        if decision == HouseVideo.Status.APPROVED:
            profile = getattr(video.house.landlord, "landlord_profile", None)
            if profile is None or not profile.verified:
                return Response(
                    {"detail": "An unverified landlord's video cannot be approved"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        video.status = decision
        video.save(update_fields=["status"])
        return Response(HouseVideoSerializer(video, context={"request": request}).data)


class AdminCategoryListView(APIView):
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        return Response(CategorySerializer(category_queryset(public_only=True), many=True, context={"request": request}).data)

    def post(self, request):
        serializer = CategoryWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        category = category_queryset().get(pk=serializer.instance.pk)
        return Response(CategorySerializer(category, context={"request": request}).data, status=status.HTTP_201_CREATED)


class AdminCategoryDetailView(APIView):
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def patch(self, request, category_id):
        category = get_object_or_404(Category, pk=category_id)
        serializer = CategoryWriteSerializer(category, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        category = category_queryset().get(pk=category.pk)
        return Response(CategorySerializer(category, context={"request": request}).data)

    def delete(self, request, category_id):
        category = get_object_or_404(Category, pk=category_id)
        try:
            category.delete()
        except ProtectedError:
            return Response({"detail": "This category still has houses"}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminOverviewView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response(
            {
                "tenants": User.objects.filter(role=User.Role.TENANT).count(),
                "landlords": User.objects.filter(role=User.Role.LANDLORD).count(),
                "listings_pending": House.objects.filter(approval_status=House.Approval.PENDING).count(),
                "listings_approved": House.objects.filter(approval_status=House.Approval.APPROVED).count(),
                "inspections_pending": Inspection.objects.filter(status=Inspection.Status.PENDING).count(),
            }
        )


class HouseMessageListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, house_id):
        house = get_object_or_404(House, pk=house_id)
        user = request.user
        if user.role == User.Role.TENANT:
            if not public_houses().filter(pk=house_id).exists():
                return Response({"detail": "Not allowed"}, status=403)
            qs = PropertyMessage.objects.filter(house=house, tenant=user)
        elif user.role == User.Role.ADMIN:
            qs = PropertyMessage.objects.filter(house=house)
        else:
            return Response({"detail": "Not allowed"}, status=403)
        return Response(
            [
                {
                    "id": str(row.id),
                    "body": row.body,
                    "sender_role": row.sender_role,
                    "created_at": row.created_at,
                }
                for row in qs
            ]
        )

    def post(self, request, house_id):
        if request.user.role != User.Role.TENANT:
            return Response({"detail": "Tenants message the platform about a listing"}, status=403)
        house = get_object_or_404(public_houses(), pk=house_id)
        body = (request.data.get("body") or "").strip()
        if len(body) < 3:
            return Response({"body": "Enter a message"}, status=400)
        msg = PropertyMessage.objects.create(
            house=house,
            tenant=request.user,
            body=body,
            sender_role=User.Role.TENANT,
        )
        from .notifications import send_user_email

        for admin in User.objects.filter(role=User.Role.ADMIN, email__gt=""):
            send_user_email(
                admin,
                type_key="property_message",
                subject="HouseHunt NG — tenant message",
                body=f"{request.user.full_name} wrote about {house.title}:\n\n{body}",
            )
        return Response(
            {"id": str(msg.id), "body": msg.body, "sender_role": msg.sender_role, "created_at": msg.created_at},
            status=201,
        )


class PlaceAutocompleteView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        query = request.query_params.get("q", "").strip()
        if len(query) < 2:
            return Response([])
        try:
            return Response(autocomplete(query, request.query_params.get("session", "")))
        except PlacesError as exc:
            return Response({"detail": exc.message}, status=exc.status)


class PlaceDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, place_id):
        try:
            return Response(place_details(place_id, request.query_params.get("session", "")))
        except PlacesError as exc:
            return Response({"detail": exc.message}, status=exc.status)
