import mimetypes

from django.db import IntegrityError
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from listings.permissions import IsLandlordRole

from .models import LandlordProfile, User
from .serializers import LandlordProfileSerializer, RegisterSerializer, UserSerializer, UsernameTokenSerializer
from .throttling import LoginRateThrottle

ALLOWED_ID_TYPES = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
MAX_ID_BYTES = 8 * 1024 * 1024


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = serializer.save()
        except IntegrityError:
            return Response({"detail": "Username or email already registered"}, status=status.HTTP_400_BAD_REQUEST)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = UsernameTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(
            {
                "access": serializer.validated_data["access"],
                "refresh": serializer.validated_data["refresh"],
                "user": UserSerializer(serializer.user).data,
            }
        )


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class LandlordProfileView(APIView):
    permission_classes = [IsLandlordRole]

    def get(self, request):
        profile, _ = LandlordProfile.objects.get_or_create(user=request.user)
        return Response(LandlordProfileSerializer(profile).data)

    def patch(self, request):
        profile, _ = LandlordProfile.objects.get_or_create(user=request.user)
        serializer = LandlordProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(LandlordProfileSerializer(profile).data)


class LandlordDocumentView(APIView):
    permission_classes = [IsLandlordRole]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"file": "Choose an ID document"}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_ID_BYTES:
            return Response({"file": "ID document must be 8 MB or smaller"}, status=status.HTTP_400_BAD_REQUEST)
        content_type = getattr(upload, "content_type", "") or ""
        if content_type not in ALLOWED_ID_TYPES:
            return Response({"file": "Upload a JPEG, PNG, WEBP or PDF"}, status=status.HTTP_400_BAD_REQUEST)
        profile, _ = LandlordProfile.objects.get_or_create(user=request.user)
        if profile.id_document:
            profile.id_document.delete(save=False)
        profile.id_document = upload
        if profile.verified:
            profile.verified = False
            profile.rejection_reason = ""
        profile.save()
        return Response(LandlordProfileSerializer(profile).data)


class ResubmitVerificationView(APIView):
    permission_classes = [IsLandlordRole]

    def post(self, request):
        profile = get_object_or_404(LandlordProfile, user=request.user)
        if profile.verification_state == "incomplete":
            return Response(
                {"detail": "Add your date of birth, a valid ID and your bank details first"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        profile.verified = False
        profile.rejection_reason = ""
        profile.save()
        return Response(LandlordProfileSerializer(profile).data)


class IdDocumentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id):
        if request.user.role != User.Role.ADMIN and request.user.id != user_id:
            raise PermissionDenied("You cannot view this document")
        profile = get_object_or_404(LandlordProfile, user_id=user_id)
        if not profile.id_document:
            return Response({"detail": "No ID document uploaded"}, status=status.HTTP_404_NOT_FOUND)
        content_type = mimetypes.guess_type(profile.id_document.name)[0] or "application/octet-stream"
        return FileResponse(profile.id_document.open("rb"), content_type=content_type)


# Re-exported so urls can point the refresh route at simplejwt.
TokenRefresh = TokenRefreshView
