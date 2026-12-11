"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/data-table";
import { ApiError, api } from "@/lib/api";
import { formatNaira, formatWhen } from "@/lib/format";
import type { WalletLedgerEntry, WalletSummary, WithdrawalRequest } from "@/lib/types";

export function WalletPanel() {
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [amountNaira, setAmountNaira] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"amount" | "otp">("amount");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    api<WalletSummary>("/api/me/wallet/")
      .then(setSummary)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load wallet"));
  };

  useEffect(() => {
    load();
  }, []);

  const requestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const naira = parseInt(amountNaira.replace(/\D/g, ""), 10);
    if (!naira || naira < 1000) {
      setError("Minimum withdrawal is ₦1,000");
      setBusy(false);
      return;
    }
    try {
      const res = await api<{ challenge_id: string; detail: string }>("/api/me/wallet/withdrawal-otp/", {
        method: "POST",
        json: { amount_kobo: naira * 100 },
      });
      setChallengeId(res.challenge_id);
      setStep("otp");
      setMessage(res.detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send code");
    } finally {
      setBusy(false);
    }
  };

  const confirmWithdrawal = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/wallet/withdrawals/", {
        method: "POST",
        json: { challenge_id: challengeId, otp },
      });
      setMessage("Withdrawal submitted. An admin will process it offline.");
      setStep("amount");
      setOtp("");
      setAmountNaira("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not confirm withdrawal");
    } finally {
      setBusy(false);
    }
  };

  if (!summary) {
    return <p className="text-sm text-muted-foreground">{error ?? "Loading wallet…"}</p>;
  }

  const ledgerRows: WalletLedgerEntry[] = summary.ledger;
  const withdrawalRows: WithdrawalRequest[] = summary.withdrawals;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Available balance</p>
          <p className="text-3xl font-bold text-brand-600">{formatNaira(summary.available_kobo)}</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Rent in escrow (not yet released)</p>
          <p className="text-3xl font-bold">{formatNaira(summary.escrow_kobo)}</p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Withdraw to your bank</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          We email a one-time code to confirm each withdrawal. Payouts are processed offline by an admin.
        </p>
        {message && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {step === "amount" ? (
          <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={requestOtp}>
            <label className="flex-1 text-sm">
              Amount (₦)
              <Input
                className="mt-1"
                value={amountNaira}
                onChange={(e) => setAmountNaira(e.target.value)}
                placeholder="e.g. 50000"
                inputMode="numeric"
              />
            </label>
            <Button type="submit" disabled={busy}>
              Send email code
            </Button>
          </form>
        ) : (
          <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={confirmWithdrawal}>
            <label className="flex-1 text-sm">
              Confirmation code
              <Input className="mt-1" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6-digit code" />
            </label>
            <Button type="submit" disabled={busy}>
              Confirm withdrawal
            </Button>
            <Button type="button" variant="secondary" onClick={() => setStep("amount")}>
              Back
            </Button>
          </form>
        )}
      </div>

      <h3 className="font-semibold">Ledger</h3>
      <DataTable
        rows={ledgerRows}
        searchText={(row) => `${row.kind} ${row.note} ${row.entry_type}`}
        searchPlaceholder="Search ledger"
        empty="No ledger entries yet."
        columns={[
          { id: "created_at", header: "When", cell: (row) => formatWhen(row.created_at) },
          { id: "kind", header: "Type", cell: (row) => row.kind.replace(/_/g, " ") },
          { id: "entry_type", header: "Entry", cell: (row) => row.entry_type },
          { id: "amount_kobo", header: "Amount", cell: (row) => formatNaira(row.amount_kobo) },
          { id: "balance_after_kobo", header: "Balance", cell: (row) => formatNaira(row.balance_after_kobo) },
        ]}
      />

      <h3 className="font-semibold">Withdrawal requests</h3>
      <DataTable
        rows={withdrawalRows}
        searchText={(row) => row.status}
        empty="No withdrawals yet."
        columns={[
          { id: "created_at", header: "Requested", cell: (row) => formatWhen(row.created_at) },
          { id: "amount_kobo", header: "Amount", cell: (row) => formatNaira(row.amount_kobo) },
          { id: "status", header: "Status", cell: (row) => row.status.replace(/_/g, " ") },
        ]}
      />
    </div>
  );
}