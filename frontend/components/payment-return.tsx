"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/shell";
import { StatusBadge } from "@/components/status-badge";
import { ApiError, api } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import type { PaymentRecord } from "@/lib/types";

const SETTLED = new Set(["held", "paid", "released", "failed", "refunded"]);

function ReturnBody() {
  const params = useSearchParams();
  const paymentId = params.get("payment");
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!paymentId) return;
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      try {
        const rows = await api<PaymentRecord[]>("/api/me/payments/");
        const found = rows.find((row) => row.id === paymentId) ?? null;
        if (stopped) return;
        setPayment(found);
        if (!found || !SETTLED.has(found.status)) timer = window.setTimeout(tick, 2000);
      } catch (err) {
        if (!stopped) setError(err instanceof ApiError ? err.message : "Could not check the payment");
      }
    };
    tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paymentId]);

  const waiting = payment && !SETTLED.has(payment.status);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-12">
        <h1 className="text-2xl font-semibold">Payment</h1>
        {!paymentId && <p className="mt-3 text-sm text-muted-foreground">This return link is missing a payment.</p>}
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {paymentId && !payment && !error && <p className="mt-3 text-sm text-muted-foreground">Checking Bachs…</p>}
        {payment && (
          <div className="card mt-4 space-y-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium">{payment.house_title}</p>
              <StatusBadge status={payment.status} />
            </div>
            <p className="text-sm text-muted-foreground">Total {formatNaira(payment.total_kobo)}</p>
            {waiting && <p className="text-sm">Waiting for Bachs to confirm the payment. This page updates on its own.</p>}
            {payment.status === "held" && <p className="text-sm">Payment received. The rent is held until an admin releases it to the landlord.</p>}
            {payment.status === "failed" && <p className="text-sm">This payment did not complete. You can start again from the listing.</p>}
            <Link href={`/houses/${payment.house_id}`} className="btn-secondary">
              Back to the listing
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

export function PaymentReturn() {
  return (
    <RequireAuth roles={["tenant", "admin"]}>
      <ReturnBody />
    </RequireAuth>
  );
}
