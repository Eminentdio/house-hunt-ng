export type Role = "tenant" | "landlord" | "admin";

export interface User {
  id: string;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role: Role;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  cover_image_url: string | null;
  house_count: number;
}

export interface HouseMedia {
  id: string;
  kind: "photo" | "tour360";
  room_label: string;
  url: string;
  sort_order: number;
}

export interface HouseVideo {
  id: string;
  area_label: string;
  duration_sec: number | null;
  size_bytes: number | null;
  status: string;
  url: string | null;
  sort_order: number;
}

export interface Renovation {
  id: string;
  area: string;
  area_label: string;
  percent_complete: number;
  note: string;
  created_at: string;
}

export interface House {
  id: string;
  landlord_id: string;
  landlord_name: string;
  landlord_phone: string | null;
  landlord_verified: boolean;
  title: string;
  description: string;
  house_type: string;
  category_id: string;
  category: Category;
  location_text: string;
  city: string;
  lat: number | null;
  lng: number | null;
  vacant_space: number;
  house_status: string;
  annual_rent_kobo: number;
  agreement_fee_kobo: number;
  legal_fee_kobo: number;
  caution_fee_kobo: number;
  service_charge_kobo: number;
  fee_rate: string;
  fee_kobo: number;
  total_kobo: number;
  move_in_total_kobo: number;
  platform_verified: boolean;
  verification_checks: {
    identity_confirmed_at: string | null;
    physical_inspected_at: string | null;
    location_confirmed_at: string | null;
  };
  inspection_count?: number;
  tenancy_period_months: number;
  is_available: boolean;
  approval_status: string;
  rejection_reason: string;
  created_at: string;
  media: HouseMedia[];
  videos: HouseVideo[];
  renovations: Renovation[];
  saved: boolean;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface LandlordProfile {
  user_id: string;
  date_of_birth: string | null;
  has_id_document: boolean;
  bank_account_name: string;
  bank_code: string;
  account_number_last4: string;
  verified: boolean;
  rejection_reason: string;
  verification_state: "verified" | "rejected" | "incomplete" | "pending";
  username?: string;
  full_name?: string;
  email?: string;
  phone?: string;
}

export interface Inspection {
  id: string;
  house_id: string;
  house_title: string;
  house_city: string;
  tenant_id: string;
  tenant_name: string;
  requested_at: string;
  scheduled_at: string | null;
  status: string;
}

export interface Bank {
  name: string;
  code: string;
}

export interface PaymentRecord {
  id: string;
  status: string;
  rent_kobo: number;
  fee_kobo: number;
  total_kobo: number;
  fee_rate: string;
  paid_at: string | null;
  escrow_released_at: string | null;
  checkout_id: string;
  checkout_url: string;
  house_id: string;
  house_title: string;
  tenant_name: string;
  created_at: string;
}

export interface PlatformConfig {
  fee_rate: string;
  max_videos: number;
  max_video_seconds: number;
  max_video_size_mb: number;
}

export interface WalletLedgerEntry {
  id: string;
  entry_type: string;
  amount_kobo: number;
  balance_after_kobo: number;
  kind: string;
  note: string;
  payment_id: string;
  withdrawal_id: string;
  created_at: string;
}

export interface WithdrawalRequest {
  id: string;
  amount_kobo: number;
  status: string;
  admin_note: string;
  created_at: string;
  processed_at: string | null;
  landlord_name?: string;
  landlord_email?: string;
  bank_code?: string;
  account_last4?: string;
}

export interface WalletSummary {
  available_kobo: number;
  escrow_kobo: number;
  ledger: WalletLedgerEntry[];
  withdrawals: WithdrawalRequest[];
}
