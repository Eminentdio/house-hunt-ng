from django.urls import path

from .views import (
    IdDocumentDownloadView,
    LandlordDocumentView,
    LandlordProfileView,
    LoginView,
    MeView,
    RegisterView,
    ResubmitVerificationView,
    TokenRefresh,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("token/", LoginView.as_view(), name="token"),
    path("token/refresh/", TokenRefresh.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("me/landlord-profile/", LandlordProfileView.as_view(), name="landlord_profile"),
    path("me/landlord-profile/document/", LandlordDocumentView.as_view(), name="landlord_document"),
    path("me/landlord-profile/resubmit/", ResubmitVerificationView.as_view(), name="landlord_resubmit"),
    path("users/<uuid:user_id>/id-document/", IdDocumentDownloadView.as_view(), name="id_document"),
]
