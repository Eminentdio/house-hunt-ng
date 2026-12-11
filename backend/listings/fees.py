from decimal import Decimal, ROUND_HALF_UP

from .models import House, PlatformSetting


def fee_rate():
    raw = PlatformSetting.get_value("fee_rate", "0.15")
    try:
        return Decimal(raw)
    except Exception:
        return Decimal("0.15")


def split_rent(rent_kobo, rate=None):
    rate = fee_rate() if rate is None else rate
    fee = int((Decimal(rent_kobo) * rate).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return rate, fee, int(rent_kobo) + fee


def listing_fees(house: House, rate=None):
    """Tenant-facing move-in breakdown (annual rent + line items + platform fee on rent only)."""
    rate, platform_kobo, rent_plus_platform = split_rent(house.annual_rent_kobo, rate)
    extra = (
        int(house.agreement_fee_kobo or 0)
        + int(house.legal_fee_kobo or 0)
        + int(house.caution_fee_kobo or 0)
        + int(house.service_charge_kobo or 0)
    )
    total_kobo = rent_plus_platform + extra
    return {
        "fee_rate": rate,
        "platform_fee_kobo": platform_kobo,
        "rent_kobo": int(house.annual_rent_kobo),
        "agreement_fee_kobo": int(house.agreement_fee_kobo or 0),
        "legal_fee_kobo": int(house.legal_fee_kobo or 0),
        "caution_fee_kobo": int(house.caution_fee_kobo or 0),
        "service_charge_kobo": int(house.service_charge_kobo or 0),
        "move_in_total_kobo": total_kobo,
    }