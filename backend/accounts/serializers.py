import re
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers


def _generate_unique_username(email: str) -> str:
    local_part = email.split("@")[0]
    base = re.sub(r"[^a-zA-Z0-9_.-]", "", local_part)[:30] or "user"
    candidate = base
    suffix = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{base[:24]}_{suffix}"
        suffix += 1
    return candidate


class UserSerializer(serializers.ModelSerializer):
    has_usable_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "date_joined",
            "has_usable_password",
        ]
        read_only_fields = ["id", "username", "date_joined", "has_usable_password"]

    def get_has_usable_password(self, obj: User) -> bool:
        return obj.has_usable_password()


class RegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True)
    username = serializers.CharField(required=False, allow_blank=True, max_length=150)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["username", "email", "first_name", "last_name", "password"]

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if not normalized:
            raise serializers.ValidationError("Email address is required.")
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if cleaned and User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("This username is already taken.")
        return cleaned

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def create(self, validated_data):
        email = validated_data["email"]
        username = validated_data.get("username", "").strip()
        if not username:
            username = _generate_unique_username(email)

        user = User.objects.create_user(
            username=username,
            email=email,
            first_name=validated_data.get("first_name", "").strip(),
            last_name=validated_data.get("last_name", "").strip(),
            password=validated_data["password"],
        )
        return user


class EmailOrUsernameLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=True)
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        raw_identifier = (
            attrs.get("identifier")
            or attrs.get("email")
            or attrs.get("username")
            or ""
        ).strip()
        password = attrs.get("password") or ""

        if not raw_identifier or not password:
            raise serializers.ValidationError("Email/username and password are required.")

        # 1. Exact username match (preserves all legacy username accounts)
        user = User.objects.filter(username=raw_identifier).first()
        if user is not None:
            auth_user = authenticate(username=user.username, password=password)
            if auth_user is not None and auth_user.is_active:
                attrs["user"] = auth_user
                return attrs

        # 2. Case-insensitive email lookup (handles legacy duplicate emails safely)
        email_candidates = list(User.objects.filter(email__iexact=raw_identifier))
        matched_users = []
        for candidate in email_candidates:
            if candidate.has_usable_password() and candidate.check_password(password) and candidate.is_active:
                matched_users.append(candidate)

        if len(matched_users) == 1:
            attrs["user"] = matched_users[0]
            return attrs

        raise serializers.ValidationError("Invalid credentials.")


class ProfileUpdateSerializer(serializers.ModelSerializer):
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)

    class Meta:
        model = User
        fields = ["first_name", "last_name"]


class EmailChangeRequestSerializer(serializers.Serializer):
    new_email = serializers.EmailField(required=True)

    def validate_new_email(self, value: str) -> str:
        normalized = value.strip().lower()
        user: User = self.context["user"]
        if normalized == (user.email or "").strip().lower():
            raise serializers.ValidationError("This is already your current email address.")
        if User.objects.filter(email__iexact=normalized).exclude(pk=user.pk).exists():
            raise serializers.ValidationError("This email address is already registered to another account.")
        return normalized


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    new_password = serializers.CharField(required=True, write_only=True, min_length=8)

    def validate(self, attrs):
        user: User = self.context["user"]
        old_password = attrs.get("old_password", "")
        new_password = attrs.get("new_password", "")

        if user.has_usable_password():
            if not old_password or not user.check_password(old_password):
                raise serializers.ValidationError({"old_password": "Current password is incorrect."})

        validate_password(new_password, user=user)
        return attrs
