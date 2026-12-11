import hashlib
import hmac
import json
import time
import urllib.error
import urllib.request
from decimal import Decimal

from django.conf import settings


class BachsError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def api_base():
    configured = settings.BACHS_API_BASE
    if configured:
        return configured
    key = settings.BACHS_API_KEY or ""
    if key.startswith("sk_live_"):
        return "https://api.bachs.io"
    return "https://sandbox-api.bachs.io"


def naira_amount(kobo):
    return f"{(Decimal(kobo) / Decimal(100)).quantize(Decimal('0.01'))}"


def checkout_payload(payment, user, success_url, cancel_url):
    return {
        "pricing": {"currency": "NGN", "amount": naira_amount(payment.total_kobo)},
        "payment_method_types": ["NGN_CARD", "NGN_BANK_TRANSFER"],
        "customer": {"email": user.email, "name": user.full_name},
        "success_url": success_url,
        "cancel_url": cancel_url,
        "reference": str(payment.id),
        "metadata": {
            "payment_id": str(payment.id),
            "agreement_id": str(payment.agreement_id),
            "house_id": str(payment.agreement.house_id),
        },
        "expires_in_minutes": 60,
    }


def create_checkout(payment, user, success_url, cancel_url):
    if not settings.BACHS_API_KEY:
        raise BachsError(
            "Rent checkout needs a Bachs API key. Add BACHS_API_KEY to the API environment.",
            status=503,
        )
    body = json.dumps(checkout_payload(payment, user, success_url, cancel_url)).encode()
    request = urllib.request.Request(
        f"{api_base()}/v1/checkout-sessions",
        data=body,
        headers={
            "Authorization": f"Bearer {settings.BACHS_API_KEY}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode()
        try:
            message = json.loads(detail).get("detail") or detail
        except json.JSONDecodeError:
            message = detail or "Bachs could not start checkout"
        raise BachsError(str(message), status=502) from exc
    except urllib.error.URLError as exc:
        raise BachsError("Could not reach Bachs. Try again in a moment.", status=502) from exc
    checkout_id = payload.get("checkout_id") or payload.get("id")
    checkout_url = payload.get("checkout_url")
    if not checkout_id or not checkout_url:
        raise BachsError("Bachs did not return a checkout link.", status=502)
    return checkout_id, checkout_url


def verify_signature(header, raw_body, secret, now=None, tolerance=300):
    if not header or not secret:
        return False
    parts = [part.split("=", 1) for part in header.split(",") if "=" in part]
    timestamps = [value for key, value in parts if key == "t"]
    signatures = [value for key, value in parts if key == "v1"]
    if not timestamps or not signatures:
        return False
    try:
        timestamp = int(timestamps[0])
    except ValueError:
        return False
    current = time.time() if now is None else now
    if abs(current - timestamp) > tolerance:
        return False
    expected = hmac.new(secret.encode(), f"{timestamp}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, signature) for signature in signatures)
