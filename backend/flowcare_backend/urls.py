from django.contrib import admin
from django.urls import path, include
from hospital import views as hospital_views
from hospital import openapi as hospital_openapi

urlpatterns = [
    path('admin/', admin.site.urls),
    path('health/', hospital_views.health_check),
    path('swagger/', hospital_openapi.swagger_ui_view),
    path('redoc/', hospital_openapi.redoc_ui_view),
    path('api/v1/', include('hospital.urls')),
]
