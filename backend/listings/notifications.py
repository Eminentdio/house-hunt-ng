from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from .models import NotificationLog


def _from_email():
    return getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@househunt.local")


def send_user_email(user, *, type_key: str, subject: str, body: str) -> NotificationLog:
    log = NotificationLog.objects.create(user=user, type=type_key, subject=subject, status="pending")
    try:
        if user.email:
            send_mail(subject, body, _from_email(), [user.email], fail_silently=False)
            log.status = "sent"
            log.sent_at = timezone.now()
        else:
            log.status = "skipped_no_email"
    except Exception as exc:
        log.status = f"failed:{exc.__class__.__name__}"
    log.save(update_fields=["status", "sent_at"])
    return log


def send_withdrawal_otp(user, code: str) -> NotificationLog:
    subject = "HouseHunt NG — withdrawal confirmation code"
    body = (
        f"Hi {user.full_name},\n\n"
        f"Your withdrawal confirmation code is: {code}\n"
        "It expires in 10 minutes. If you did not request this, ignore this email.\n"
    )
    return send_user_email(user, type_key="withdrawal_otp", subject=subject, body=body)