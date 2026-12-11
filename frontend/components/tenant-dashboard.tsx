"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Calendar, Heart, Home } from "lucide-react";
import { DashboardFrame } from "@/components/dashboard-frame";
import { tenantNav } from "@/components/dashboard-nav";
import { DataTable } from "@/components/data-table";
import { HouseCard } from "@/components/house-card";
import { PaymentsPanel } from "@/components/payments-panel";
import { RequireAuth } from "@/components/require-auth";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import type { House, Inspection } from "@/lib/types";

function TenantHome() {
  const { user } = useAuth();
  const params = useSearchParams();
  const tab = params.get("tab") ?? "";
  const [saved, setSaved] = useState<House[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    api<House[]>("/api/me/saved/").then(setSaved).catch(() => setSaved([]));
    api<Inspection[]>("/api/me/inspections/").then(setInspections).catch(() => setInspections([]));
  };

  useEffect(() => {
    load();
  }, []);

  const cancel = async (id: string) => {
    setMessage(null);
    try {
      await api(`/api/me/inspections/${id}/`, { method: "PATCH", json: { status: "cancelled" } });
      load();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not cancel that inspection");
    }
  };

  const visibleInspections = status ? inspections.filter((item) => item.status === status) : inspections;
  const title = tab === "saved" ? "Saved homes" : tab === "inspections" ? "Inspections" : tab === "payments" ? "Payments" : "Overview";

  return (
    <DashboardFrame title={title} description={`Welcome, ${user?.full_name ?? "tenant"}`} nav={tenantNav}>
      {message && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
      {tab === "" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link href="/categories">
            <Card className="h-full transition hover:border-primary">
              <CardHeader>
                <Home className="h-5 w-5 text-primary" />
                <CardTitle>Browse houses</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">Approved homes, with rent and the platform fee shown separately.</CardContent>
            </Card>
          </Link>
          <Link href="/tenant?tab=saved">
            <Card className="h-full">
              <CardHeader>
                <Heart className="h-5 w-5 text-primary" />
                <CardTitle>Saved homes</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{saved.length} saved</CardContent>
            </Card>
          </Link>
          <Link href="/tenant?tab=inspections">
            <Card className="h-full">
              <CardHeader>
                <Calendar className="h-5 w-5 text-primary" />
                <CardTitle>Inspections</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{inspections.filter((item) => item.status !== "cancelled").length} active</CardContent>
            </Card>
          </Link>
        </div>
      )}
      {tab === "saved" && (
        saved.length === 0 ? (
          <p className="text-sm text-muted-foreground">Homes you save will show up here.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {saved.map((house) => (
              <HouseCard key={house.id} house={house} />
            ))}
          </div>
        )
      )}
      {tab === "inspections" && (
        <DataTable
          rows={visibleInspections}
          searchPlaceholder="Search home or city"
          searchText={(row) => `${row.house_title} ${row.house_city} ${row.status}`}
          empty="No inspections match."
          filters={[
            {
              id: "status",
              label: "Status",
              value: status,
              onChange: setStatus,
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
            { id: "city", header: "City", sortable: true, sortValue: (row) => row.house_city, cell: (row) => row.house_city },
            { id: "requested", header: "Requested", sortable: true, sortValue: (row) => row.requested_at, cell: (row) => formatWhen(row.requested_at) },
            { id: "scheduled", header: "Scheduled", sortable: true, sortValue: (row) => row.scheduled_at ?? "", cell: (row) => (row.scheduled_at ? formatWhen(row.scheduled_at) : "—") },
            { id: "status", header: "Status", sortable: true, sortValue: (row) => row.status, cell: (row) => <StatusBadge status={row.status} /> },
          ]}
          actions={(row) => (row.status === "pending" ? [{ label: "Cancel", destructive: true, onClick: () => cancel(row.id) }] : [])}
        />
      )}
      {tab === "payments" && <PaymentsPanel />}
    </DashboardFrame>
  );
}

export function TenantDashboard() {
  return (
    <RequireAuth roles={["tenant", "admin"]}>
      <TenantHome />
    </RequireAuth>
  );
}
