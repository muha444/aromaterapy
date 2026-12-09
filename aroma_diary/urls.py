from django.contrib import admin
from django.urls import path, include
from django.views.generic import TemplateView
from diary import views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', TemplateView.as_view(template_name='home.html'), name='home'),
    path('accounts/', include('django.contrib.auth.urls')),
    path('register/', views.register, name='register'),
    path('legal/privacy/', TemplateView.as_view(template_name='legal/privacy_policy.html'), name='privacy_policy'),
    path('legal/consent/', TemplateView.as_view(template_name='legal/consent.html'), name='consent'),
    path('diary/', include('diary.urls')),
]