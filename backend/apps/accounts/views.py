from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.utils.decorators import method_decorator
from rest_framework import generics, mixins, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.activity.audit import audit
from .models import PasswordChangeRequest, User
from .permissions import IsManager
from .serializers import ManagedUserSerializer, PasswordChangeRequestSerializer, UserSerializer


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"csrfToken": get_token(request)})


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        username = (request.data.get("username") or "").strip()
        password = request.data.get("password") or ""
        user = authenticate(request, username=username, password=password)
        if user is None or not user.is_active:
            audit(None, "auth.login_failed", "user", "", {"username": username[:150]})
            return Response(
                {"detail": "Invalid username or password."}, status=status.HTTP_400_BAD_REQUEST
            )
        login(request, user)
        audit(user, "auth.login", "user", user.id)
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    def post(self, request):
        audit(request.user, "auth.logout", "user", request.user.id)
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    def get(self, request):
        data = UserSerializer(request.user).data
        data["support_email"] = settings.GENETHREAD["SUPPORT_EMAIL"]
        data["archive_days"] = settings.GENETHREAD["ARCHIVE_DAYS"]
        return Response(data)


class ManagedUserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                         mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Site managers create and edit accounts (including their own). No hard delete:
    deactivate instead (is_active=false), which blocks login but keeps records and audit history."""

    serializer_class = ManagedUserSerializer
    permission_classes = [permissions.IsAuthenticated, IsManager]
    pagination_class = None
    queryset = User.objects.all().order_by("-is_active", "last_name", "first_name", "username")

    def perform_create(self, serializer):
        user = serializer.save()
        audit(self.request.user, "user.created", "user", user.id,
              {"username": user.username, "role": user.role})

    def perform_update(self, serializer):
        before = {f: getattr(serializer.instance, f) for f in AUDITED_USER_FIELDS}
        user = serializer.save()
        changed = sorted(f for f in AUDITED_USER_FIELDS if getattr(user, f) != before[f])
        password_set = getattr(user, "_password_was_set", False)
        if changed:
            audit(self.request.user, "user.updated", "user", user.id,
                  {"username": user.username, "fields": changed})
        if password_set:
            audit(self.request.user, "user.password_set", "user", user.id, {"username": user.username})
            # A manager setting the password fulfils any pending change request from that user.
            PasswordChangeRequest.objects.filter(
                user=user, status=PasswordChangeRequest.Status.PENDING
            ).update(status=PasswordChangeRequest.Status.COMPLETED,
                     resolved_at=timezone.now(), resolved_by=self.request.user)
            if user.pk == self.request.user.pk:
                # Changing your own password would otherwise end your current session.
                update_session_auth_hash(self.request, user)


AUDITED_USER_FIELDS = ("username", "first_name", "last_name", "email", "role", "is_active")


class PasswordChangeRequestListCreate(generics.ListCreateAPIView):
    serializer_class = PasswordChangeRequestSerializer

    def get_queryset(self):
        return PasswordChangeRequest.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        obj = serializer.save(user=self.request.user)
        audit(self.request.user, "auth.password_change_requested", "password_request", obj.id)
