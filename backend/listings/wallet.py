"""Landlord wallet balances and idempotent ledger postings."""

from django.db import IntegrityError, models, transaction

from accounts.models import User

from .models import LandlordWallet, Payment, WalletLedgerEntry, WithdrawalRequest


class WalletError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


def get_or_create_wallet(user: User) -> LandlordWallet:
    if user.role != User.Role.LANDLORD:
        raise WalletError("Only landlords have a wallet", status=403)
    wallet, _ = LandlordWallet.objects.get_or_create(user=user)
    return wallet


def wallet_balance(wallet: LandlordWallet) -> int:
    credits = (
        WalletLedgerEntry.objects.filter(wallet=wallet, entry_type=WalletLedgerEntry.EntryType.CREDIT).aggregate(
            total=models.Sum("amount_kobo")
        )["total"]
        or 0
    )
    debits = (
        WalletLedgerEntry.objects.filter(wallet=wallet, entry_type=WalletLedgerEntry.EntryType.DEBIT).aggregate(
            total=models.Sum("amount_kobo")
        )["total"]
        or 0
    )
    return int(credits - debits)


def escrow_balance_kobo(landlord: User) -> int:
    total = (
        Payment.objects.filter(
            agreement__house__landlord=landlord,
            status=Payment.Status.HELD,
        ).aggregate(sum=models.Sum("rent_kobo"))["sum"]
        or 0
    )
    return int(total)


def post_ledger(
    wallet: LandlordWallet,
    *,
    entry_type: str,
    amount_kobo: int,
    kind: str,
    idempotency_key: str,
    payment=None,
    withdrawal=None,
    note: str = "",
) -> WalletLedgerEntry:
    if amount_kobo <= 0:
        raise WalletError("Amount must be positive")
    existing = WalletLedgerEntry.objects.filter(idempotency_key=idempotency_key).first()
    if existing:
        return existing
    try:
        with transaction.atomic():
            LandlordWallet.objects.select_for_update().get(pk=wallet.pk)
            balance = wallet_balance(wallet)
            if entry_type == WalletLedgerEntry.EntryType.DEBIT and balance < amount_kobo:
                raise WalletError("Insufficient wallet balance")
            if entry_type == WalletLedgerEntry.EntryType.CREDIT:
                balance_after = balance + amount_kobo
            else:
                balance_after = balance - amount_kobo
            return WalletLedgerEntry.objects.create(
                wallet=wallet,
                entry_type=entry_type,
                amount_kobo=amount_kobo,
                balance_after_kobo=balance_after,
                kind=kind,
                idempotency_key=idempotency_key,
                payment=payment,
                withdrawal=withdrawal,
                note=note,
            )
    except IntegrityError:
        return WalletLedgerEntry.objects.get(idempotency_key=idempotency_key)


def credit_rent_release(payment: Payment) -> WalletLedgerEntry | None:
    landlord = payment.agreement.house.landlord
    wallet = get_or_create_wallet(landlord)
    return post_ledger(
        wallet,
        entry_type=WalletLedgerEntry.EntryType.CREDIT,
        amount_kobo=payment.rent_kobo,
        kind=WalletLedgerEntry.Kind.RENT_RELEASE,
        idempotency_key=f"rent-release-{payment.id}",
        payment=payment,
        note=f"Rent released for {payment.agreement.house.title}",
    )


def debit_withdrawal(withdrawal: WithdrawalRequest) -> WalletLedgerEntry:
    return post_ledger(
        withdrawal.wallet,
        entry_type=WalletLedgerEntry.EntryType.DEBIT,
        amount_kobo=withdrawal.amount_kobo,
        kind=WalletLedgerEntry.Kind.WITHDRAWAL,
        idempotency_key=f"withdrawal-{withdrawal.id}",
        withdrawal=withdrawal,
        note="Withdrawal request",
    )


def credit_withdrawal_reversal(withdrawal: WithdrawalRequest) -> WalletLedgerEntry:
    return post_ledger(
        withdrawal.wallet,
        entry_type=WalletLedgerEntry.EntryType.CREDIT,
        amount_kobo=withdrawal.amount_kobo,
        kind=WalletLedgerEntry.Kind.WITHDRAWAL_REVERSAL,
        idempotency_key=f"withdrawal-reversal-{withdrawal.id}",
        withdrawal=withdrawal,
        note="Withdrawal rejected — funds returned",
    )