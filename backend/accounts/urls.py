from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

urlpatterns = [
    path("register/", views.register, name="register"),
    path("login/", views.login_view, name="login"),
    path("refresh/", TokenRefreshView.as_view(), name="refresh"),
    path("google/", views.google_auth, name="google_auth"),
    path("password-reset/", views.password_reset_request, name="password_reset"),
    path("password-reset/confirm/", views.password_reset_confirm, name="password_reset_confirm"),
    path("verify-email/", views.verify_registration_email, name="verify_registration_email"),
    path("resend-verification/", views.resend_verification_email, name="resend_verification_email"),
    path("email-change/", views.email_change_request, name="email_change_request"),
    path("email-change/confirm/", views.email_change_confirm, name="email_change_confirm"),
    path("me/", views.me, name="me"),
    path("change-password/", views.change_password, name="change_password"),
]
