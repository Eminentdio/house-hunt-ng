"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { DashboardFrame } from "@/components/dashboard-frame";
import { landlordNav } from "@/components/dashboard-nav";
import { DataTable } from "@/components/data-table";
import { coverPhoto } from "@/components/house-card";
import { PaymentsPanel } from "@/components/payments-panel";
import { WalletPanel } from "@/components/wallet-panel";
import { RequireAuth } from "@/components/require-auth";
import { StatusBadge } from "@/components/status-badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api, apiBlob } from "@/lib/api";
import { formatNaira, formatWhen } from "@/lib/format";
import type { Bank, House, Inspection, LandlordProfile } from "@/lib/types";

function Banner({ profile }: { profile: LandlordProfile | null }) {
  if (!profile) return null;
  if (profile.verification_state === "verified") {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
        <p className="font-semibold">Verified landlord</p>
        <p>Your listings can be approved and shown to tenants.</p>
      </div>
    );
  }
  if (profile.verification_state === "pending") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-semibold">Verification under review</p>
        <p>You can prepare listings meanwhile. None go live until you are verified.</p>
      </div>
    );
  }
  if (profile.verification_state === "rejected") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-semibold">Verification was not approved</p>
        <p>Reason: {profile.rejection_reason}</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-semibold">Complete your profile to get verified</p>
      <p>Add your date of birth, a valid ID and your bank details.</p>
    </div>
  );
}

function LandlordHome() {
  const params = useSearchParams();
  const tab = params.get("tab") ?? "";
  const [houses, setHouses] = useState<House[]>([]);
  const [profile, setProfile] = useState<LandlordProfile | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [approval, setApproval] = useState("");
  const [inspectionStatus, setInspectionStatus] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dob, setDob] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [scheduling, setScheduling] = useState<Inspection | null>(null);
  const [when, setWhen] = useState("");
  const [nextStatus, setNextStatus] = useState("scheduled");

  const load = () => {
    api<House[]>("/api/me/houses/").then(setHouses).catch(() => setHouses([]));
    api<LandlordProfile>("/api/auth/me/landlord-profile/")
      .then((data) => {
        setProfile(data);
        setDob(data.date_of_birth ?? "");
        setBankCode(data.bank_code ?? "");
        setAccountName(data.bank_account_name ?? "");
      })
      .catch(() => setProfile(null));
    api<Inspection[]>("/api/me/inspections/").then(setInspections).catch(() => setInspections([]));
    api<Bank[]>("/api/banks/").then(setBanks).catch(() => setBanks([]));
  };

  useEffect(() => {
    load();
  }, []);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await api<LandlordProfile>("/api/auth/me/landlord-profile/", {
        method: "PATCH",
        json: { date_of_birth: dob || null, bank_code: bankCode, bank_account_name: accountName, account_number: accountNumber },
      });
      setProfile(updated);
      setAccountNumber("");
      setMessage(updated.account_number_last4 ? `Saved. We store only the last 4 digits (•••• ${updated.account_number_last4}).` : "Profile saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save your profile");
    } finally {
      setSaving(false);
    }
  };

  const uploadId = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const body = new FormData();
    body.append("file", file);
    try {
      setProfile(await api<LandlordProfile>("/api/auth/me/landlord-profile/document/", { method: "POST", body }));
      setMessage("ID uploaded.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload the ID");
    }
  };

  const resubmitProfile = async () => {
    setError(null);
    try {
      setProfile(await api<LandlordProfile>("/api/auth/me/landlord-profile/resubmit/", { method: "POST" }));
      setMessage("Sent for another review.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not resubmit");
    }
  };

  const removeHouse = async (house: House) => {
    if (!confirm(`Delete “${house.title}”?`)) return;
    await api(`/api/me/houses/${house.id}/`, { method: "DELETE" });
    load();
  };

  const saveInspection = async () => {
    if (!scheduling) return;
    setError(null);
    try {
      await api(`/api/me/inspections/${scheduling.id}/`, {
        method: "PATCH",
        json: { status: nextStatus, scheduled_at: when ? new Date(when).toISOString() : null },
      });
      setScheduling(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the inspection");
    }
  };

  const listed = approval ? houses.filter((house) => house.approval_status === approval) : houses;
  const viewing = inspectionStatus ? inspections.filter((item) => item.status === inspectionStatus) : inspections;
  const titles: Record<string, string> = {
    "": "My listings",
    profile: "Profile",
    inspections: "Inspections",
    payments: "Payments",
    wallet: "Wallet",
  };

  return (
    <DashboardFrame title={titles[tab] ?? "Landlord"} description="List your houses. Tenants pay you the full rent." nav={landlordNav}>
      {message && <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {tab === "" && (
        <div className="space-y-4">
          <Banner profile={profile} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Every listing is checked before tenants can see it.</p>
            <Link href="/landlord/houses/new" className="btn-primary">
              <Plus className="h-4 w-4" /> Add house
            </Link>
          </div>
          <DataTable
            rows={listed}
            searchPlaceholder="Search title or city"
            searchText={(row) => `${row.title} ${row.city} ${row.location_text} ${row.approval_status}`}
            empty="You have not listed a house yet."
            filters={[
              {
                id: "approval",
                label: "Approval",
                value: approval,
                onChange: setApproval,
                options: [
                  { value: "", label: "All" },
                  { value: "draft", label: "Draft" },
                  { value: "pending", label: "Pending" },
                  { value: "approved", label: "Approved" },
                  { value: "rejected", label: "Rejected" },
                ],
              },
            ]}
            columns={[
              {
                id: "home",
                header: "Home",
                sortable: true,
                sortValue: (row) => row.title,
                cell: (row) => (
                  <span className="flex items-center gap-3">
                    <span className="hidden h-10 w-14 overflow-hidden rounded-lg bg-muted sm:block">
                      {coverPhoto(row) ? <img src={coverPhoto(row) ?? ""} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span>
                      <span className="block font-medium">{row.title}</span>
                      <span className="block text-xs text-muted-foreground">{row.location_text}</span>
                    </span>
                  </span>
                ),
              },
              { id: "city", header: "City", sortable: true, sortValue: (row) => row.city, cell: (row) => row.city },
              { id: "rent", header: "Rent / year", sortable: true, sortValue: (row) => row.annual_rent_kobo, cell: (row) => formatNaira(row.annual_rent_kobo) },
              { id: "status", header: "Status", sortable: true, sortValue: (row) => row.approval_status, cell: (row) => <StatusBadge status={row.approval_status} /> },
            ]}
            actions={(row) => [
              { label: "Edit", onClick: () => { window.location.href = `/landlord/houses/${row.id}`; } },
              { label: "Delete", destructive: true, onClick: () => removeHouse(row) },
            ]}
          />
        </div>
      )}

      {tab === "profile" && (
        <form onSubmit={saveProfile} className="max-w-xl space-y-4">
          <Banner profile={profile} />
          <Accordion type="multiple" defaultValue={["identity", "bank"]} className="rounded-2xl border bg-card px-4">
            <AccordionItem value="identity">
              <AccordionTrigger>Identity</AccordionTrigger>
              <AccordionContent className="space-y-4 pb-4">
                <label className="block text-sm font-medium">
                  Date of birth
                  <input className="field mt-1.5" type="date" value={dob} onChange={(event) => setDob(event.target.value)} required />
                </label>
                <label className="block text-sm font-medium">
                  Government ID (JPEG, PNG or PDF, max 8 MB)
                  <input className="field mt-1.5" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => uploadId(event.target.files?.[0] ?? null)} />
                </label>
                {profile?.has_id_document && (
                  <button
                    type="button"
                    className="text-sm font-medium text-primary"
                    onClick={async () => {
                      const blob = await apiBlob(`/api/auth/users/${profile.user_id}/id-document/`);
                      window.open(URL.createObjectURL(blob), "_blank");
                    }}
                  >
                    View uploaded ID
                  </button>
                )}
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="bank">
              <AccordionTrigger>Bank details</AccordionTrigger>
              <AccordionContent className="space-y-4 pb-4">
                <label className="block text-sm font-medium">
                  Bank
                  <select className="field mt-1.5" value={bankCode} onChange={(event) => setBankCode(event.target.value)} required>
                    <option value="">Choose a bank</option>
                    {banks.map((bank) => (
                      <option key={bank.code} value={bank.code}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-medium">
                  Account name
                  <input className="field mt-1.5" value={accountName} onChange={(event) => setAccountName(event.target.value)} required />
                </label>
                <label className="block text-sm font-medium">
                  Account number
                  <input className="field mt-1.5" inputMode="numeric" placeholder={profile?.account_number_last4 ? `On file •••• ${profile.account_number_last4}` : "10 digits"} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} />
                </label>
                <p className="text-xs text-muted-foreground">We keep only the last 4 digits. The full number is not stored.</p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <div className="flex flex-wrap gap-2">
            <Button disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save profile
            </Button>
            {profile?.verification_state === "rejected" && (
              <Button type="button" variant="secondary" onClick={resubmitProfile}>
                I&apos;ve fixed it — review again
              </Button>
            )}
          </div>
        </form>
      )}

      {tab === "inspections" && (
        <DataTable
          rows={viewing}
          searchPlaceholder="Search home or tenant"
          searchText={(row) => `${row.house_title} ${row.tenant_name} ${row.status}`}
          empty="No viewing requests yet."
          filters={[
            {
              id: "status",
              label: "Status",
              value: inspectionStatus,
              onChange: setInspectionStatus,
              options: [
                { value: "", label: "All" },
                { value: "pending", label: "Pending" },
                { value: "scheduled", label: "Scheduled" },
                { value: "completed", label: "Completed" },
                { value: "cancelled", label: "Cancelled" },
              ],
            },
          ]}
          columns={[
            { id: "home", header: "Home", sortable: true, sortValue: (row) => row.house_title, cell: (row) => row.house_title },
            { id: "tenant", header: "Tenant", sortable: true, sortValue: (row) => row.tenant_name, cell: (row) => row.tenant_name },
            { id: "requested", header: "Requested", sortable: true, sortValue: (row) => row.requested_at, cell: (row) => formatWhen(row.requested_at) },
            { id: "scheduled", header: "Scheduled", sortable: true, sortValue: (row) => row.scheduled_at ?? "", cell: (row) => (row.scheduled_at ? formatWhen(row.scheduled_at) : "—") },
            { id: "status", header: "Status", sortable: true, sortValue: (row) => row.status, cell: (row) => <StatusBadge status={row.status} /> },
          ]}
          actions={(row) => [
            {
              label: "Update",
              onClick: () => {
                setScheduling(row);
                setWhen(row.scheduled_at ? row.scheduled_at.slice(0, 16) : "");
                setNextStatus(row.status);
              },
            },
          ]}
        />
      )}

      {tab === "payments" && <PaymentsPanel />}
      {tab === "wallet" && <WalletPanel />}

      <Dialog open={scheduling !== null} onOpenChange={(open) => !open && setScheduling(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Update inspection</DialogTitle>
            <DialogDescription>{scheduling?.house_title} · {scheduling?.tenant_name}</DialogDescription>
          </DialogHeader>
          <label className="block text-sm">
            When
            <input className="field mt-1.5" type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
          </label>
          <label className="mt-3 block text-sm">
            Status
            <select className="field mt-1.5" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
              <option value="pending">Pending</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <Button className="mt-4" onClick={saveInspection}>
            Save
          </Button>
        </DialogContent>
      </Dialog>
    </DashboardFrame>
  );
}

export function LandlordDashboard() {
  return (
    <RequireAuth roles={["landlord"]}>
      <LandlordHome />
    </RequireAuth>
  );
}
