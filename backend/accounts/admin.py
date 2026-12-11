from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import LandlordProfile, User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    list_display = ("username", "full_name", "email", "phone", "role", "is_staff")
    list_filter = ("role", "is_staff", "is_superuser")
    search_fields = ("username", "full_name", "email", "phone")
    fieldsets = DjangoUserAdmin.fieldsets + (("HouseHunt", {"fields": ("full_name", "phone", "role")}),)
    add_fieldsets = DjangoUserAdmin.add_fieldsets + (
        ("HouseHunt", {"fields": ("full_name", "phone", "role", "email")}),
    )


@admin.register(LandlordProfile)
class LandlordProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "verified", "has_document", "bank_code", "account_number_last4")
    list_filter = ("verified",)
    search_fields = ("user__username", "user__full_name", "bank_account_name")
    exclude = ("id_document",)
    readonly_fields = ("has_document",)

    @admin.display(boolean=True, description="ID on file")
    def has_document(self, obj):
        return bool(obj.id_document)
