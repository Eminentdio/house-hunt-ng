"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { ApiError, api } from "@/lib/api";
import { formatNaira, formatWhen } from "@/lib/format";
import type { PaymentRecord } from "@/lib/types";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "held", label: "Held" },
  { value: "released", label: "Released" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

export function PaymentsPanel({ canRelease = false }: { canRelease?: boolean }) {
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api<PaymentRecord[]>("/api/me/payments/")
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load payments"));
  };

  useEffect(() => {
    load();
  }, []);

  const visible = status ? rows.filter((row) => row.status === status) : rows;

  const release = async (row: PaymentRecord) => {
    setError(null);
    setMessage(null);
    try {
      await api(`/api/admin/payments/${row.id}/release/`, { method: "POST" });
      setMessage(`Rent for ${row.house_title} is marked released.`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not release that payment");
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Tenants pay rent plus the platform fee through Bachs. Held payments stay with HouseHunt until an admin releases them.
      </p>
      {message && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <DataTable
        rows={visible}
        searchPlaceholder="Search home or tenant"
        searchText={(row) => `${row.house_title} ${row.tenant_name} ${row.status}`}
        empty="No payments yet."
        filters={[{ id: "status", label: "Status", value: status, onChange: setStatus, options: STATUS_OPTIONS }]}
        columns={[
          {
            id: "home",
            header: "Home",
            sortable: true,
            sortValue: (row) => row.house_title,
            cell: (row) => (
              <Link href={`/houses/${row.house_id}`} className="font-medium hover:text-primary">
                {row.house_title}
              </Link>
            ),
          },
          { id: "tenant", header: "Tenant", sortable: true, sortValue: (row) => row.tenant_name, cell: (row) => row.tenant_name },
          { id: "rent", header: "Rent", sortable: true, sortValue: (row) => row.rent_kobo, cell: (row) => formatNaira(row.rent_kobo) },
          { id: "fee", header: "Fee", sortable: true, sortValue: (row) => row.fee_kobo, cell: (row) => formatNaira(row.fee_kobo) },
          { id: "total", header: "Total", sortable: true, sortValue: (row) => row.total_kobo, cell: (row) => formatNaira(row.total_kobo) },
          { id: "status", header: "Status", sortable: true, sortValue: (row) => row.status, cell: (row) => <StatusBadge status={row.status} /> },
          { id: "when", header: "Created", sortable: true, sortValue: (row) => row.created_at, cell: (row) => formatWhen(row.created_at) },
        ]}
        actions={(row) => {
          const items = [];
          if (row.checkout_url) {
            items.push({ label: "Continue payment", onClick: () => { window.location.href = row.checkout_url; } });
          }
          if (canRelease && row.status === "held") {
            items.push({ label: "Release rent", onClick: () => release(row) });
          }
          return items;
        }}
      />
    </div>
  );
}
