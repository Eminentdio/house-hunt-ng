"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DashboardFrame } from "@/components/dashboard-frame";
import { adminNav } from "@/components/dashboard-nav";
import { DataTable, type RowAction } from "@/components/data-table";
import { PaymentsPanel } from "@/components/payments-panel";
import { RequireAuth } from "@/components/require-auth";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api, apiBlob, asList } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import { formatWhen } from "@/lib/format";
import type { Category, House, LandlordProfile, Paginated, WithdrawalRequest } from "@/lib/types";

function AdminHome() {
  const params = useSearchParams();
  const tab = params.get("tab") ?? "";
  const [houses, setHouses] = useState<House[]>([]);
  const [landlords, setLandlords] = useState<LandlordProfile[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState("pending");
  const [landlordFilter, setLandlordFilter] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [rejectingHouse, setRejectingHouse] = useState<House | null>(null);
  const [rejectingLandlord, setRejectingLandlord] = useState<LandlordProfile | null>(null);
  const [videoHouse, setVideoHouse] = useState<House | null>(null);
  const [approvingHouse, setApprovingHouse] = useState<House | null>(null);
  const [checkIdentity, setCheckIdentity] = useState(true);
  const [checkPhysical, setCheckPhysical] = useState(true);
  const [checkLocation, setCheckLocation] = useState(true);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [overview, setOverview] = useState<Record<string, number> | null>(null);

  const load = () => {
    const query = filter ? `?approval_status=${filter}&page_size=100` : "?page_size=100";
    api<Paginated<House>>(`/api/admin/houses/${query}`)
      .then((data) => setHouses(asList(data)))
      .catch(() => setHouses([]));
    api<LandlordProfile[]>("/api/admin/landlords/").then(setLandlords).catch(() => setLandlords([]));
    api<Category[]>("/api/admin/categories/").then(setCategories).catch(() => setCategories([]));
    api<WithdrawalRequest[]>("/api/admin/withdrawals/").then(setWithdrawals).catch(() => setWithdrawals([]));
    api<Record<string, number>>("/api/admin/overview/").then(setOverview).catch(() => setOverview(null));
  };

  useEffect(() => {
    load();
  }, [filter]);

  const reviewHouse = async (
    house: House,
    approval_status: "approved" | "rejected",
    rejection_reason = "",
    verification_checks?: Record<string, boolean>,
  ) => {
    setError(null);
    setMessage(null);
    try {
      await api(`/api/admin/houses/${house.id}/review/`, {
        method: "POST",
        json: { approval_status, rejection_reason, verification_checks },
      });
      setMessage(approval_status === "approved" ? "Listing approved." : "Listing rejected.");
      setRejectingHouse(null);
      setApprovingHouse(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not review the listing");
    }
  };

  const reviewVideo = async (videoId: string, status: "approved" | "rejected") => {
    setError(null);
    try {
      await api(`/api/admin/videos/${videoId}/review/`, { method: "POST", json: { status } });
      load();
      setVideoHouse((current) => (current ? { ...current, videos: current.videos.map((video) => (video.id === videoId ? { ...video, status } : video)) } : current));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not review the video");
    }
  };

  const reviewLandlord = async (profile: LandlordProfile, verified: boolean, rejection_reason = "") => {
    setError(null);
    try {
      await api(`/api/admin/landlords/${profile.user_id}/review/`, { method: "POST", json: { verified, rejection_reason } });
      setMessage(verified ? "Landlord verified." : "Landlord sent back.");
      setRejectingLandlord(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not review the landlord");
    }
  };

  const openId = async (userId: string) => {
    const blob = await apiBlob(`/api/auth/users/${userId}/id-document/`);
    window.open(URL.createObjectURL(blob), "_blank");
  };

  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/admin/categories/", { method: "POST", json: { name: form.get("name"), slug: form.get("slug") } });
      event.currentTarget.reset();
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the category");
    }
  };

  const visibleLandlords = landlordFilter ? landlords.filter((profile) => profile.verification_state === landlordFilter) : landlords;
  const updateWithdrawal = async (row: WithdrawalRequest, status: string) => {
    setError(null);
    try {
      await api(`/api/admin/withdrawals/${row.id}/`, { method: "POST", json: { status, admin_note: reason } });
      setMessage(`Withdrawal marked ${status}.`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update withdrawal");
    }
  };

  const titles: Record<string, string> = {
    "": "Listings",
    landlords: "Landlords",
    categories: "Categories",
    payments: "Payments",
    withdrawals: "Withdrawals",
  };

  return (
    <DashboardFrame title={titles[tab] ?? "Admin"} description="Verify landlords, review listings, and release held rent." nav={adminNav}>
      {message && <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {tab === "" && overview && (
        <div className="mb-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Tenants", overview.tenants],
            ["Landlords", overview.landlords],
            ["Pending listings", overview.listings_pending],
            ["Live listings", overview.listings_approved],
            ["Pending inspections", overview.inspections_pending],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl border bg-card p-4">
              <p className="text-muted-foreground">{label}</p>
              <p className="text-2xl font-bold">{count}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "" && (
        <DataTable
          rows={houses}
          searchPlaceholder="Search title, city, or landlord"
          searchText={(row) => `${row.title} ${row.city} ${row.landlord_name} ${row.approval_status}`}
          empty="Nothing in this queue."
          filters={[
            {
              id: "approval",
              label: "Status",
              value: filter,
              onChange: setFilter,
              options: [
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "", label: "All" },
              ],
            },
          ]}
          columns={[
            { id: "home", header: "Home", sortable: true, sortValue: (row) => row.title, cell: (row) => <span className="font-medium">{row.title}</span> },
            { id: "landlord", header: "Landlord", sortable: true, sortValue: (row) => row.landlord_name, cell: (row) => row.landlord_name },
            { id: "city", header: "City", sortable: true, sortValue: (row) => row.city, cell: (row) => row.city },
            { id: "rent", header: "Rent / year", sortable: true, sortValue: (row) => row.annual_rent_kobo, cell: (row) => formatNaira(row.annual_rent_kobo) },
            { id: "verified", header: "Verified", sortable: true, sortValue: (row) => (row.landlord_verified ? 1 : 0), cell: (row) => (row.landlord_verified ? "Yes" : "No") },
            { id: "status", header: "Status", sortable: true, sortValue: (row) => row.approval_status, cell: (row) => <StatusBadge status={row.approval_status} /> },
          ]}
          actions={(row) => {
            const items: RowAction[] = [
              {
                label: "Approve",
                onClick: () => {
                  setApprovingHouse(row);
                  setCheckIdentity(true);
                  setCheckPhysical(true);
                  setCheckLocation(true);
                },
              },
              { label: "Reject", destructive: true, onClick: () => { setReason(""); setRejectingHouse(row); } },
            ];
            if (row.videos.length > 0) items.push({ label: "Review videos", onClick: () => setVideoHouse(row) });
            return items;
          }}
        />
      )}

      {tab === "landlords" && (
        <DataTable
          rows={visibleLandlords}
          searchPlaceholder="Search name, username, or email"
          searchText={(row) => `${row.full_name ?? ""} ${row.username ?? ""} ${row.email ?? ""} ${row.phone ?? ""}`}
          empty="No landlords yet."
          filters={[
            {
              id: "state",
              label: "Verification",
              value: landlordFilter,
              onChange: setLandlordFilter,
              options: [
                { value: "", label: "All" },
                { value: "pending", label: "Pending" },
                { value: "verified", label: "Verified" },
                { value: "rejected", label: "Rejected" },
                { value: "incomplete", label: "Incomplete" },
              ],
            },
          ]}
          columns={[
            { id: "name", header: "Name", sortable: true, sortValue: (row) => row.full_name ?? "", cell: (row) => row.full_name },
            { id: "username", header: "Username", sortable: true, sortValue: (row) => row.username ?? "", cell: (row) => `@${row.username}` },
            { id: "phone", header: "Phone", cell: (row) => row.phone },
            { id: "bank", header: "Account", cell: (row) => (row.account_number_last4 ? `•••• ${row.account_number_last4}` : "—") },
            { id: "state", header: "Status", sortable: true, sortValue: (row) => row.verification_state, cell: (row) => <StatusBadge status={row.verification_state} /> },
          ]}
          actions={(row) => {
            const items: RowAction[] = [];
            if (row.has_id_document) items.push({ label: "View ID", onClick: () => openId(row.user_id) });
            items.push({ label: "Verify", onClick: () => reviewLandlord(row, true) });
            items.push({ label: "Reject", destructive: true, onClick: () => { setReason(""); setRejectingLandlord(row); } });
            return items;
          }}
        />
      )}

      {tab === "categories" && (
        <div className="space-y-4">
          <form onSubmit={addCategory} className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-sm font-medium">
              Name
              <input className="field mt-1.5" name="name" required />
            </label>
            <label className="text-sm font-medium">
              Slug
              <input className="field mt-1.5" name="slug" placeholder="optional" />
            </label>
            <Button>Add category</Button>
          </form>
          <DataTable
            rows={categories}
            searchPlaceholder="Search categories"
            searchText={(row) => `${row.name} ${row.slug}`}
            empty="No categories yet."
            columns={[
              { id: "name", header: "Name", sortable: true, sortValue: (row) => row.name, cell: (row) => row.name },
              { id: "slug", header: "Slug", sortable: true, sortValue: (row) => row.slug, cell: (row) => `/${row.slug}` },
              { id: "count", header: "Available homes", sortable: true, sortValue: (row) => row.house_count, cell: (row) => row.house_count },
            ]}
            actions={(row) => [
              {
                label: "Delete",
                destructive: true,
                onClick: async () => {
                  if (!confirm(`Delete ${row.name}?`)) return;
                  try {
                    await api(`/api/admin/categories/${row.id}/`, { method: "DELETE" });
                    load();
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "Could not delete the category");
                  }
                },
              },
            ]}
          />
        </div>
      )}

      {tab === "payments" && <PaymentsPanel canRelease />}

      {tab === "withdrawals" && (
        <DataTable
          rows={withdrawals}
          searchPlaceholder="Search landlord"
          searchText={(row) => `${row.landlord_name ?? ""} ${row.landlord_email ?? ""} ${row.status}`}
          empty="No withdrawal requests."
          columns={[
            { id: "landlord", header: "Landlord", cell: (row) => row.landlord_name },
            { id: "amount", header: "Amount", cell: (row) => formatNaira(row.amount_kobo) },
            { id: "bank", header: "Bank", cell: (row) => `${row.bank_code ?? ""} •••• ${row.account_last4 ?? ""}` },
            { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
            { id: "created", header: "Requested", cell: (row) => formatWhen(row.created_at) },
          ]}
          actions={(row) => [
            { label: "Processing", onClick: () => updateWithdrawal(row, "processing") },
            { label: "Mark paid", onClick: () => updateWithdrawal(row, "paid") },
            { label: "Reject", destructive: true, onClick: () => updateWithdrawal(row, "rejected") },
          ]}
        />
      )}

      <Dialog open={approvingHouse !== null} onOpenChange={(open) => !open && setApprovingHouse(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Approve listing</DialogTitle>
            <DialogDescription>{approvingHouse?.title}</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Confirm all three checks before the Verified badge is shown to tenants.</p>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={checkIdentity} onChange={(e) => setCheckIdentity(e.target.checked)} />
            Landlord identity confirmed
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={checkPhysical} onChange={(e) => setCheckPhysical(e.target.checked)} />
            Property physically inspected
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={checkLocation} onChange={(e) => setCheckLocation(e.target.checked)} />
            Location confirmed
          </label>
          <Button
            className="mt-4"
            onClick={() =>
              approvingHouse &&
              reviewHouse(approvingHouse, "approved", "", {
                identity_confirmed: checkIdentity,
                physical_inspected: checkPhysical,
                location_confirmed: checkLocation,
              })
            }
          >
            Approve listing
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectingHouse !== null} onOpenChange={(open) => !open && setRejectingHouse(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Reject listing</DialogTitle>
            <DialogDescription>{rejectingHouse?.title}</DialogDescription>
          </DialogHeader>
          <textarea className="field min-h-24 py-2" placeholder="Tell the landlord what to fix" value={reason} onChange={(event) => setReason(event.target.value)} />
          <Button className="mt-3" variant="destructive" onClick={() => rejectingHouse && reviewHouse(rejectingHouse, "rejected", reason)}>
            Reject listing
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectingLandlord !== null} onOpenChange={(open) => !open && setRejectingLandlord(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Send landlord back</DialogTitle>
            <DialogDescription>{rejectingLandlord?.full_name}</DialogDescription>
          </DialogHeader>
          <textarea className="field min-h-24 py-2" placeholder="Reason" value={reason} onChange={(event) => setReason(event.target.value)} />
          <Button className="mt-3" variant="destructive" onClick={() => rejectingLandlord && reviewLandlord(rejectingLandlord, false, reason)}>
            Reject verification
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={videoHouse !== null} onOpenChange={(open) => !open && setVideoHouse(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Videos</DialogTitle>
            <DialogDescription>{videoHouse?.title}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">
            {videoHouse?.videos.map((video) => (
              <li key={video.id} className="flex flex-col gap-2 rounded-xl border p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {video.area_label} · {video.status.replaceAll("_", " ")}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => reviewVideo(video.id, "approved")}>Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => reviewVideo(video.id, "rejected")}>Reject</Button>
                </span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </DashboardFrame>
  );
}

export function AdminDashboard() {
  return (
    <RequireAuth roles={["admin"]}>
      <AdminHome />
    </RequireAuth>
  );
}
