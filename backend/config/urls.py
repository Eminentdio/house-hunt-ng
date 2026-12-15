from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

admin.site.site_header = "HouseHunt NG"
admin.site.site_title = "HouseHunt NG"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("listings.urls")),
]

# Public listing media (DEBUG and production). ID documents stay on private storage + auth API.
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
