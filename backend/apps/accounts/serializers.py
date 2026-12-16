from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import PasswordChangeRequest, User


class UserSerializer(serializers.ModelSerializer):
    is_manager = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "role", "is_manager",
            "date_joined", "last_login",
        ]
        read_only_fields = fields


class ManagedUserSerializer(serializers.ModelSerializer):
    """Site-manager view of any account: create and edit users, set passwords, roles, status.

    `password` is write-only and optional on update (blank = leave unchanged). Passwords are
    checked against AUTH_PASSWORD_VALIDATORS and never returned or audited.
    """

    is_manager = serializers.BooleanField(read_only=True)
    password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=False,
        style={"input_type": "password"},
    )
    pending_password_request = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "role", "is_active",
            "is_manager", "date_joined", "last_login", "password", "pending_password_request",
        ]
        read_only_fields = ["id", "is_manager", "date_joined", "last_login"]

    def get_pending_password_request(self, obj):
        return obj.password_requests.filter(status=PasswordChangeRequest.Status.PENDING).exists()

    def validate_username(self, value):
        value = value.strip()
        qs = User.objects.filter(username__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("That username is already taken.")
        return value

    def validate(self, attrs):
        request = self.context["request"]
        editing_self = self.instance is not None and self.instance.pk == request.user.pk
        if editing_self:
            # Guard against locking yourself (and possibly everyone) out.
            if "role" in attrs and attrs["role"] != User.Role.MANAGER:
                raise serializers.ValidationError(
                    {"role": "You can't remove your own Site Manager role. Ask another site manager."})
            if attrs.get("is_active") is False:
                raise serializers.ValidationError(
                    {"is_active": "You can't deactivate your own account."})

        password = attrs.get("password") or ""
        if self.instance is None and not password:
            raise serializers.ValidationError({"password": "Set an initial password for the new user."})
        if password:
            candidate = self.instance or User(
                username=attrs.get("username", ""), first_name=attrs.get("first_name", ""),
                last_name=attrs.get("last_name", ""), email=attrs.get("email", ""))
            try:
                validate_password(password, user=candidate)
            except DjangoValidationError as e:
                raise serializers.ValidationError({"password": list(e.messages)})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", "") or ""
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        instance._password_was_set = bool(password)
        return instance


class PasswordChangeRequestSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = PasswordChangeRequest
        fields = ["id", "username", "reason", "status", "created_at", "resolved_at"]
        read_only_fields = ["id", "username", "status", "created_at", "resolved_at"]
