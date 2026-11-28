import uuid

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import (
    ChangePasswordSerializer,
    EmailChangeRequestSerializer,
    EmailOrUsernameLoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
    _generate_unique_username,
)

EMAIL_TOKEN_SALT = "HireLens AI-email-verification"


def _smtp_configured() -> bool:
    return bool(getattr(settings, "EMAIL_HOST", ""))


def _issue_tokens_for_user(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {
        "user": UserSerializer(user).data,
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def _create_signed_email_token(payload: dict) -> str:
    data = {**payload, "jti": uuid.uuid4().hex}
    return signing.dumps(data, salt=EMAIL_TOKEN_SALT)


def _consume_signed_email_token(token: str, expected_purpose: str) -> dict:
    max_age = getattr(settings, "EMAIL_VERIFICATION_TIMEOUT", 3600)
    data = signing.loads(token, salt=EMAIL_TOKEN_SALT, max_age=max_age)
    if not isinstance(data, dict) or data.get("purpose") != expected_purpose:
        raise signing.BadSignature("Invalid token purpose.")
    jti = data.get("jti")
    if not jti:
        raise signing.BadSignature("Missing token identifier.")
    cache_key = f"used_email_token:{jti}"
    if cache.get(cache_key):
        raise signing.BadSignature("Token has already been used.")
    cache.set(cache_key, True, timeout=max_age)
    return data


def _send_registration_verification(user: User) -> bool:
    token = _create_signed_email_token({
        "purpose": "verify_registration",
        "uid": user.pk,
        "email": user.email,
    })
    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
    verify_link = f"{frontend_url}/verify-email?token={token}"
    sent = send_mail(
        subject="HireLens AI — Verify your email address",
        message=(
            f"Hello {user.first_name or user.username},\n\n"
            f"Welcome to HireLens AI! Please verify your email address using the link below "
            f"(valid for 1 hour):\n\n{verify_link}\n\n"
            f"If you did not create this account, you can ignore this message."
        ),
        from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@HireLens AI.local"),
        recipient_list=[user.email],
        fail_silently=True,
    )
    return sent > 0


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        _send_registration_verification(user)
        payload = _issue_tokens_for_user(user)
        payload["email_verification_sent"] = True
        payload["smtp_configured"] = _smtp_configured()
        return Response(payload, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    serializer = EmailOrUsernameLoginSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.validated_data["user"]
        return Response(_issue_tokens_for_user(user), status=status.HTTP_200_OK)
    return Response(
        {"detail": "Invalid email/username or password."},
        status=status.HTTP_401_UNAUTHORIZED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def google_auth(request):
    token = request.data.get("credential") or request.data.get("id_token")
    if not token or not isinstance(token, str):
        return Response(
            {"error": "Google ID token is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    client_id = getattr(settings, "GOOGLE_CLIENT_ID", "")
    if not client_id:
        return Response(
            {"error": "Google Sign-In is not configured on the server."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        id_info = google_id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            client_id,
        )
    except ValueError:
        return Response(
            {"error": "Invalid or expired Google ID token."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    except Exception:
        return Response(
            {"error": "Could not verify Google credentials. Please try again."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    issuer = id_info.get("iss")
    if issuer not in ("accounts.google.com", "https://accounts.google.com"):
        return Response(
            {"error": "Invalid Google token issuer."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if id_info.get("aud") != client_id:
        return Response(
            {"error": "Google token audience mismatch."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not id_info.get("email_verified"):
        return Response(
            {"error": "Your Google account email must be verified to sign in."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    email = str(id_info.get("email") or "").strip().lower()
    if not email:
        return Response(
            {"error": "No email address returned by Google."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    matching_users = list(User.objects.filter(email__iexact=email))
    if len(matching_users) > 1:
        return Response(
            {
                "error": (
                    "Multiple legacy accounts share this email address. "
                    "Please sign in using your username and password."
                )
            },
            status=status.HTTP_409_CONFLICT,
        )

    if len(matching_users) == 1:
        user = matching_users[0]
        if not user.is_active:
            return Response(
                {"error": "This account is inactive."},
                status=status.HTTP_403_FORBIDDEN,
            )
    else:
        user = User.objects.create_user(
            username=_generate_unique_username(email),
            email=email,
            first_name=str(id_info.get("given_name") or "")[:150],
            last_name=str(id_info.get("family_name") or "")[:150],
            password=None,
        )
        user.set_unusable_password()
        user.save()

    return Response(_issue_tokens_for_user(user), status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def password_reset_request(request):
    email = str(request.data.get("email") or "").strip().lower()
    smtp_ready = _smtp_configured()
    generic_message = (
        "If an account with that email exists, a password reset link has been sent."
        if smtp_ready
        else "Password reset link generated (local console email backend active — check the Django server terminal)."
    )
    generic_response = Response(
        {"message": generic_message, "smtp_configured": smtp_ready},
        status=status.HTTP_200_OK,
    )

    if not email:
        return Response(
            {"error": "Email address is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    users = list(User.objects.filter(email__iexact=email, is_active=True))
    if len(users) != 1:
        return generic_response

    user = users[0]
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
    reset_link = f"{frontend_url}/reset-password?uid={uid}&token={token}"

    send_mail(
        subject="HireLens AI — Reset your password",
        message=(
            f"Hello {user.first_name or user.username},\n\n"
            f"We received a request to reset your HireLens AI password.\n"
            f"Use the link below to set a new password (valid for 1 hour):\n\n"
            f"{reset_link}\n\n"
            f"If you did not request this, you can safely ignore this email."
        ),
        from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@HireLens AI.local"),
        recipient_list=[user.email],
        fail_silently=True,
    )

    return generic_response


password_reset_request.cls.throttle_scope = "auth_sensitive"


@api_view(["POST"])
@permission_classes([AllowAny])
def password_reset_confirm(request):
    uid = str(request.data.get("uid") or "").strip()
    token = str(request.data.get("token") or "").strip()
    new_password = str(request.data.get("new_password") or "")

    if not uid or not token or not new_password:
        return Response(
            {"error": "Reset token, user ID, and new password are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id, is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return Response(
            {"error": "Invalid or expired password reset link."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not default_token_generator.check_token(user, token):
        return Response(
            {"error": "Invalid or expired password reset link."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        return Response(
            {"error": exc.messages[0] if exc.messages else "Invalid password."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user.set_password(new_password)
    user.save()

    return Response(
        {"message": "Your password has been reset successfully. You can now sign in."},
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def verify_registration_email(request):
    token = str(request.data.get("token") or "").strip()
    if not token:
        return Response(
            {"error": "Verification token is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        data = _consume_signed_email_token(token, "verify_registration")
        user = User.objects.get(pk=data.get("uid"), is_active=True)
    except signing.SignatureExpired:
        return Response(
            {"error": "This verification link has expired. Please request a new one."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except (signing.BadSignature, User.DoesNotExist):
        return Response(
            {"error": "Invalid or already used verification link."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if (user.email or "").strip().lower() != str(data.get("email") or "").strip().lower():
        return Response(
            {"error": "This verification link no longer matches your account email."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(
        {
            "message": f"Email {user.email} has been verified successfully.",
            "email": user.email,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ScopedRateThrottle])
def resend_verification_email(request):
    if not request.user.email:
        return Response(
            {"error": "No email address is set on this account."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    _send_registration_verification(request.user)
    smtp_ready = _smtp_configured()
    return Response(
        {
            "message": (
                f"Verification link sent to {request.user.email}."
                if smtp_ready
                else f"Verification link generated for {request.user.email} (check the Django server console in local development)."
            ),
            "smtp_configured": smtp_ready,
        },
        status=status.HTTP_200_OK,
    )


resend_verification_email.cls.throttle_scope = "auth_sensitive"


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ScopedRateThrottle])
def email_change_request(request):
    serializer = EmailChangeRequestSerializer(
        data=request.data, context={"user": request.user}
    )

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )

    new_email = serializer.validated_data["new_email"]

    token = _create_signed_email_token({
        "purpose": "email_change",
        "uid": request.user.pk,
        "old_email": (request.user.email or "").strip().lower(),
        "new_email": new_email,
    })

    frontend_url = getattr(
        settings, "FRONTEND_URL", "http://localhost:5175"
    ).rstrip("/")

    verify_link = (
        f"{frontend_url}/verify-email?mode=email-change&token={token}"
    )

    try:
        sent = send_mail(
            subject="HireLens AI - Confirm your new email address",
            message=(
                f"Hello {request.user.first_name or request.user.username},\n\n"
                f"You requested to update your HireLens AI email address to {new_email}.\n"
                f"Confirm this change using the link below (valid for 1 hour):\n\n"
                f"{verify_link}\n\n"
                "If you did not request this change, you can ignore this message."
            ),
            from_email=getattr(
                settings, "DEFAULT_FROM_EMAIL", "no-reply@HireLens AI.local"
            ),
            recipient_list=[new_email],
            fail_silently=False,
        )

        if sent != 1:
            raise RuntimeError("Verification email was not dispatched.")

    except Exception:
        import logging
        logging.getLogger(__name__).exception(
            "Email-change verification email dispatch failed."
        )
        return Response(
            {"error": "Could not send verification email. Please try again."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    smtp_ready = _smtp_configured()

    return Response(
        {
            "pending_email": new_email,
            "smtp_configured": smtp_ready,
            "message": (
                f"Verification email sent to {new_email}."
                if smtp_ready
                else f"Verification email generated for {new_email}. "
                     "Open the link printed in the Django server terminal."
            ),
        },
        status=status.HTTP_200_OK,
    )


email_change_request.cls.throttle_scope = "auth_sensitive"


@api_view(["POST"])
@permission_classes([AllowAny])
def email_change_confirm(request):
    token = str(request.data.get("token") or "").strip()
    if not token:
        return Response(
            {"error": "Verification token is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        data = _consume_signed_email_token(token, "email_change")
        user = User.objects.get(pk=data.get("uid"), is_active=True)
    except signing.SignatureExpired:
        return Response(
            {"error": "This email verification link has expired. Please request a new one from Profile Settings."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except (signing.BadSignature, User.DoesNotExist):
        return Response(
            {"error": "Invalid or already used email verification link."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    expected_old = str(data.get("old_email") or "").strip().lower()
    current_email = (user.email or "").strip().lower()
    if current_email != expected_old:
        return Response(
            {"error": "This verification link is no longer valid because your email has already changed."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    new_email = str(data.get("new_email") or "").strip().lower()
    if User.objects.filter(email__iexact=new_email).exclude(pk=user.pk).exists():
        return Response(
            {"error": "This email address is now registered to another account."},
            status=status.HTTP_409_CONFLICT,
        )

    user.email = new_email
    user.save()

    return Response(
        {
            "message": f"Your email address has been updated to {new_email}.",
            "user": UserSerializer(user).data,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    if request.method == "GET":
        return Response(UserSerializer(request.user).data)

    serializer = ProfileUpdateSerializer(
        request.user, data=request.data, partial=True
    )
    if serializer.is_valid():
        serializer.save()
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password(request):
    serializer = ChangePasswordSerializer(
        data=request.data, context={"user": request.user}
    )
    if serializer.is_valid():
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        tokens = _issue_tokens_for_user(request.user)
        return Response(
            {
                "message": "Password updated successfully.",
                "access": tokens["access"],
                "refresh": tokens["refresh"],
            },
            status=status.HTTP_200_OK,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
