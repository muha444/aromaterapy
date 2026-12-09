from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Survey, DiaryEntry

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'is_superuser', 'consent_given')
    fieldsets = UserAdmin.fieldsets + (
        ('Согласие 152-ФЗ', {'fields': ('consent_given', 'consent_date')}),
    )

admin.site.register(Survey)
admin.site.register(DiaryEntry)