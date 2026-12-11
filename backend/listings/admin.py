from django.contrib import admin

from .models import (
    Agreement,
    Category,
    House,
    HouseMedia,
    HouseVideo,
    Inspection,
    NotificationLog,
    Payment,
    PlatformSetting,
    RenovationUpdate,
    SavedHouse,
)


class HouseMediaInline(admin.TabularInline):
    model = HouseMedia
    extra = 0


class HouseVideoInline(admin.TabularInline):
    model = HouseVideo
    extra = 0


@admin.register(PlatformSetting)
class PlatformSettingAdmin(admin.ModelAdmin):
    list_display = ("key", "value", "updated_at")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(House)
class HouseAdmin(admin.ModelAdmin):
    list_display = ("title", "city", "landlord", "approval_status", "house_status", "annual_rent_kobo")
    list_filter = ("approval_status", "house_status", "city", "category")
    search_fields = ("title", "location_text", "landlord__username")
    inlines = [HouseMediaInline, HouseVideoInline]


admin.site.register(Inspection)
admin.site.register(SavedHouse)
admin.site.register(Agreement)
admin.site.register(Payment)
admin.site.register(RenovationUpdate)
admin.site.register(NotificationLog)
