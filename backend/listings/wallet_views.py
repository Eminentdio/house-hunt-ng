import secrets
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User

from .models import WalletLedgerEntry, WithdrawalOtpChallenge, WithdrawalRequest
from .notifications import send_withdrawal_otp
from .permissions import IsAdminRole, IsLandlordRole
from .wallet import (
    WalletError,
    credit_withdrawal_reversal,
    debit_withdrawal,
    escrow_balance_kobo,
    get_or_create_wallet,
    wallet_balance,
)


def _ledger_row(entry: WalletLedgerEntry) -> dict:
    return {
        "id": str(entry.id),
        "entry_type": entry.entry_type,
        "amount_kobo": entry.amount_kobo,
        "balance_after_kobo": entry.balance_after_kobo,
        "kind": entry.kind,
        "note": entry.note,
        "payment_id": str(entry.payment_id) if entry.payment_id else "",
        "withdrawal_id": str(entry.withdrawal_id) if entry.withdrawal_id else "",
        "created_at": entry.created_at,
    }


def _withdrawal_row(row: WithdrawalRequest) -> dict:
    return {
        "id": str(row.id),
        "amount_kobo": row.amount_kobo,
        "status": row.status,
        "admin_note": row.admin_note,
        "created_at": row.created_at,
        "processed_at": row.processed_at,
    }


class WalletSummaryView(APIView):
    permission_classes = [IsLandlordRole]

    def get(self, request):
        wallet = get_or_create_wallet(request.user)
        ledger = list(wallet.ledger_entries.all()[:100])
        withdrawals = list(wallet.withdrawals.all()[:50])
        return Response(
            {
                "available_kobo": wallet_balance(wallet),
                "escrow_kobo": escrow_balance_kobo(request.user),
                "ledger": [_ledger_row(e) for e in ledger],
                "withdrawals": [_withdrawal_row(w) for w in withdrawals],
            }
        )


class WithdrawalOtpView(APIView):
    permission_classes = [IsLandlordRole]

    def post(self, request):
        try:
            amount_kobo = int(request.data.get("amount_kobo") or 0)
        except (TypeError, ValueError):
            return Response({"amount_kobo": "Enter an amount in kobo"}, status=status.HTTP_400_BAD_REQUEST)
        if amount_kobo < 100_000:
            return Response({"amount_kobo": "Minimum withdrawal is ₦1,000"}, status=status.HTTP_400_BAD_REQUEST)
        wallet = get_or_create_wallet(request.user)
        if wallet_balance(wallet) < amount_kobo:
            return Response({"detail": "Insufficient wallet balance"}, status=status.HTTP_400_BAD_REQUEST)
        profile = getattr(request.user, "landlord_profile", None)
        if profile is None or not profile.verified or not profile.bank_code or not profile.account_number_last4:
            return Response({"detail": "Complete bank details and verification before withdrawing"}, status=400)
        if not request.user.email:
            return Response({"detail": "Add an email to your account before withdrawing"}, status=400)

        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge = WithdrawalOtpChallenge.objects.create(
            user=request.user,
            amount_kobo=amount_kobo,
            otp_hash=make_password(code),
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        send_withdrawal_otp(request.user, code)
        return Response(
            {
                "challenge_id": str(challenge.id),
                "expires_at": challenge.expires_at,
                "detail": "A confirmation code was sent to your email.",
            }
        )


class WithdrawalConfirmView(APIView):
    permission_classes = [IsLandlordRole]

    def post(self, request):
        challenge_id = (request.data.get("challenge_id") or "").strip()
        otp = (request.data.get("otp") or "").strip()
        if not challenge_id or not otp:
            return Response({"detail": "challenge_id and otp are required"}, status=400)
        challenge = WithdrawalOtpChallenge.objects.filter(pk=challenge_id, user=request.user).first()
        if challenge is None or challenge.used_at is not None:
            return Response({"detail": "Invalid or expired code"}, status=400)
        if challenge.expires_at < timezone.now():
            return Response({"detail": "Code expired. Request a new one."}, status=400)
        if not check_password(otp, challenge.otp_hash):
            return Response({"detail": "Incorrect code"}, status=400)

        wallet = get_or_create_wallet(request.user)
        try:
            with transaction.atomic():
                challenge.used_at = timezone.now()
                challenge.save(update_fields=["used_at"])
                withdrawal = WithdrawalRequest.objects.create(
                    wallet=wallet,
                    amount_kobo=challenge.amount_kobo,
                    status=WithdrawalRequest.Status.PENDING_ADMIN,
                )
                debit_withdrawal(withdrawal)
        except WalletError as exc:
            return Response({"detail": exc.message}, status=exc.status)

        return Response(_withdrawal_row(withdrawal), status=status.HTTP_201_CREATED)


class AdminWithdrawalListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = WithdrawalRequest.objects.select_related("wallet__user").order_by("-created_at")[:200]
        rows = []
        for row in qs:
            data = _withdrawal_row(row)
            data["landlord_name"] = row.wallet.user.full_name
            data["landlord_email"] = row.wallet.user.email
            data["bank_code"] = getattr(row.wallet.user.landlord_profile, "bank_code", "") or ""
            data["account_last4"] = getattr(row.wallet.user.landlord_profile, "account_number_last4", "") or ""
            rows.append(data)
        return Response(rows)


class AdminWithdrawalUpdateView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, withdrawal_id):
        withdrawal = WithdrawalRequest.objects.select_related("wallet").filter(pk=withdrawal_id).first()
        if withdrawal is None:
            return Response({"detail": "Withdrawal not found"}, status=404)
        new_status = (request.data.get("status") or "").strip()
        note = (request.data.get("admin_note") or "").strip()
        allowed = {
            WithdrawalRequest.Status.PROCESSING,
            WithdrawalRequest.Status.PAID,
            WithdrawalRequest.Status.REJECTED,
        }
        if new_status not in allowed:
            return Response({"status": "Choose processing, paid or rejected"}, status=400)

        if new_status == WithdrawalRequest.Status.REJECTED:
            if withdrawal.status == WithdrawalRequest.Status.PAID:
                return Response({"detail": "A paid withdrawal cannot be rejected"}, status=400)
            if withdrawal.status != WithdrawalRequest.Status.REJECTED:
                try:
                    credit_withdrawal_reversal(withdrawal)
                except WalletError as exc:
                    return Response({"detail": exc.message}, status=exc.status)

        withdrawal.status = new_status
        withdrawal.admin_note = note or withdrawal.admin_note
        withdrawal.processed_by = request.user
        withdrawal.processed_at = timezone.now()
        withdrawal.save()

        from .models import AdminActionLog

        AdminActionLog.objects.create(
            actor=request.user,
            action="withdrawal_update",
            target_type="withdrawal",
            target_id=str(withdrawal.id),
            detail={"status": new_status, "note": note},
        )
        return Response(_withdrawal_row(withdrawal))