from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User

from .bachs import BachsError, create_checkout, naira_amount, verify_signature
from .fees import fee_rate, listing_fees, split_rent
from .wallet import credit_rent_release
from .models import Agreement, House, Payment, WebhookEvent
from .permissions import IsAdminRole

import json
from decimal import Decimal


def payment_queryset(user):
    qs = Payment.objects.select_related("agreement__house", "agreement__tenant")
    if user.role == User.Role.ADMIN:
        return qs
    if user.role == User.Role.LANDLORD:
        return qs.filter(agreement__house__landlord=user)
    return qs.filter(agreement__tenant=user)


def payment_payload(payment, viewer):
    agreement = payment.agreement
    data = {
        "id": str(payment.id),
        "status": payment.status,
        "rent_kobo": payment.rent_kobo,
        "fee_kobo": payment.fee_kobo,
        "total_kobo": payment.total_kobo,
        "fee_rate": str(payment.fee_rate),
        "paid_at": payment.paid_at,
        "escrow_released_at": payment.escrow_released_at,
        "checkout_id": payment.bachs_checkout_id,
        "house_id": str(agreement.house_id),
        "house_title": agreement.house.title,
        "tenant_name": agreement.tenant.full_name,
        "created_at": payment.created_at,
        "checkout_url": payment.checkout_url if viewer.id == agreement.tenant_id and payment.status == Payment.Status.PENDING else "",
    }
    return data


class PaymentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payments = payment_queryset(request.user).order_by("-created_at")
        return Response([payment_payload(payment, request.user) for payment in payments])


class CheckoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, house_id):
        if request.user.role != User.Role.TENANT:
            return Response({"detail": "Only a tenant can pay rent"}, status=status.HTTP_403_FORBIDDEN)
        house = House.objects.filter(
            pk=house_id,
            approval_status=House.Approval.APPROVED,
            is_available=True,
        ).first()
        if house is None:
            return Response({"detail": "This home is not open for payment"}, status=status.HTTP_404_NOT_FOUND)
        existing = (
            Payment.objects.filter(
                agreement__house=house,
                agreement__tenant=request.user,
                status__in=[Payment.Status.HELD, Payment.Status.PAID, Payment.Status.RELEASED],
            )
            .order_by("-created_at")
            .first()
        )
        if existing:
            return Response({"detail": "Rent for this home is already in escrow"}, status=status.HTTP_400_BAD_REQUEST)
        pending = (
            Payment.objects.filter(
                agreement__house=house,
                agreement__tenant=request.user,
                status=Payment.Status.PENDING,
            )
            .exclude(checkout_url="")
            .order_by("-created_at")
            .first()
        )
        if pending:
            return Response({"checkout_url": pending.checkout_url, "payment_id": str(pending.id)})

        rate = fee_rate()
        breakdown = listing_fees(house, rate)
        fee = breakdown["platform_fee_kobo"]
        total = breakdown["move_in_total_kobo"]
        terms = (
            f"{house.title}, {house.location_text}, {house.city}. "
            f"Yearly rent {naira_amount(house.annual_rent_kobo)} NGN. "
            f"Agreement {naira_amount(breakdown['agreement_fee_kobo'])} NGN. "
            f"Legal {naira_amount(breakdown['legal_fee_kobo'])} NGN. "
            f"Caution {naira_amount(breakdown['caution_fee_kobo'])} NGN. "
            f"Service {naira_amount(breakdown['service_charge_kobo'])} NGN. "
            f"HouseHunt fee {naira_amount(fee)} NGN ({rate}). "
            f"Total due {naira_amount(total)} NGN for {house.tenancy_period_months} months. "
            "The landlord's rent is held until move-in is confirmed."
        )
        with transaction.atomic():
            agreement = Agreement.objects.create(
                house=house,
                tenant=request.user,
                terms_snapshot=terms,
                tenant_signed_name=request.user.full_name,
                signed_at=timezone.now(),
            )
            payment = Payment.objects.create(
                agreement=agreement,
                rent_kobo=house.annual_rent_kobo,
                fee_kobo=fee,
                total_kobo=total,
                fee_rate=rate,
                status=Payment.Status.PENDING,
            )
        success_url = f"{settings.PUBLIC_APP_URL}/payments/return?payment={payment.id}"
        cancel_url = f"{settings.PUBLIC_APP_URL}/houses/{house.id}"
        try:
            checkout_id, checkout_url = create_checkout(payment, request.user, success_url, cancel_url)
        except BachsError as exc:
            payment.status = Payment.Status.FAILED
            payment.save(update_fields=["status"])
            return Response({"detail": str(exc)}, status=exc.status)
        payment.bachs_checkout_id = checkout_id
        payment.checkout_url = checkout_url
        payment.paystack_reference = checkout_id
        payment.save(update_fields=["bachs_checkout_id", "checkout_url", "paystack_reference"])
        return Response({"checkout_url": checkout_url, "payment_id": str(payment.id)})


class ReleasePaymentView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, payment_id):
        payment = Payment.objects.filter(pk=payment_id).first()
        if payment is None:
            return Response({"detail": "Payment not found"}, status=status.HTTP_404_NOT_FOUND)
        if payment.status != Payment.Status.HELD:
            return Response({"detail": "Only escrowed rent can be released"}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            payment.status = Payment.Status.RELEASED
            payment.escrow_released_at = timezone.now()
            payment.save(update_fields=["status", "escrow_released_at"])
            credit_rent_release(payment)
        from .models import AdminActionLog

        AdminActionLog.objects.create(
            actor=request.user,
            action="payment_release",
            target_type="payment",
            target_id=str(payment.id),
            detail={"rent_kobo": payment.rent_kobo},
        )
        return Response(payment_payload(payment, request.user))


def apply_collection(event):
    data = event.get("data") or {}
    reference = data.get("reference") or (data.get("metadata") or {}).get("payment_id")
    payment = Payment.objects.filter(pk=reference).first() if reference else None
    if payment is None and data.get("checkout_id"):
        payment = Payment.objects.filter(bachs_checkout_id=data.get("checkout_id")).first()
    if payment is None:
        return
    if payment.status in (Payment.Status.HELD, Payment.Status.PAID, Payment.Status.RELEASED):
        return
    currency = (data.get("currency") or "").upper()
    try:
        paid = Decimal(str(data.get("amount")))
    except Exception:
        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status"])
        return
    expected = Decimal(naira_amount(payment.total_kobo))
    if currency != "NGN" or paid != expected:
        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status"])
        return
    payment.status = Payment.Status.HELD
    payment.paid_at = timezone.now()
    payment.bachs_charge_id = data.get("charge_id") or ""
    payment.save(update_fields=["status", "paid_at", "bachs_charge_id"])
    house = payment.agreement.house
    if house.is_available:
        house.is_available = False
        house.house_status = House.Status.RENTED
        house.save(update_fields=["is_available", "house_status"])


@method_decorator(csrf_exempt, name="dispatch")
class BachsWebhookView(View):
    def post(self, request):
        secret = settings.BACHS_WEBHOOK_SECRET
        if not secret:
            return HttpResponse("Webhook secret is not configured", status=503)
        header = request.headers.get("X-Bachs-Signature-V2", "")
        if not verify_signature(header, request.body, secret):
            return HttpResponse("Invalid signature", status=400)
        try:
            event = json.loads(request.body.decode())
        except json.JSONDecodeError:
            return HttpResponse("Invalid JSON", status=400)
        event_id = event.get("id")
        event_type = event.get("type") or ""
        if not event_id:
            return HttpResponse("Missing event id", status=400)
        try:
            row = WebhookEvent.objects.create(
                id=event_id,
                event_type=event_type,
                payload=event,
                processed=False,
            )
        except IntegrityError:
            return HttpResponse("ok")
        if event_type == "collection.succeeded":
            apply_collection(event)
            row.processed = True
            row.save(update_fields=["processed"])
        return HttpResponse("ok")
