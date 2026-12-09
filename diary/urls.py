from django.urls import path
from . import views

urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('survey/<str:survey_type>/', views.survey_create, name='survey_create'),
    path('survey/detail/<int:pk>/', views.survey_detail, name='survey_detail'),
    path('entry/<int:day>/', views.diary_entry, name='diary_entry'),
    path('list/', views.diary_list, name='diary_list'),
    path('comparison/', views.comparison, name='comparison'),
    path('admin/users/', views.admin_users_list, name='admin_users_list'),
    path('admin/users/<int:user_id>/', views.admin_user_detail, name='admin_user_detail'),
]