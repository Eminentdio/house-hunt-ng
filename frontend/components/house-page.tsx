"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart, MapPin } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/shell";
import { StatusBadge } from "@/components/status-badge";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatNaira, formatWhen } from "@/lib/format";
import type { House } from "@/lib/types";

export function HousePage({ id }: { id: string }) {
  const { user } = useAuth();
  const [house, setHouse] = useState<House | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    api<House>(`/api/houses/${id}/`)
      .then(setHouse)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Listing not found"));
  };

  useEffect(() => {
    load();
  }, [id]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto max-w-lg flex-1 px-4 py-20 text-center">
          <p className="text-stone-500">{error}</p>
          <Link href="/categories" className="btn-primary mt-6">
            Browse categories
          </Link>
        </main>
      </div>
    );
  }

  if (!house) {
    return (
      <div className="min-h-screen bg-stone-50">
        <SiteHeader />
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="skeleton h-80" />
        </div>
      </div>
    );
  }

  const photos = house.media.filter((item) => item.url);
  const active = photos[photo];
  const feePercent = Math.round(parseFloat(house.fee_rate) * 100);

  const payWithBachs = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api<{ checkout_url: string }>(`/api/houses/${house.id}/checkout/`, { method: "POST" });
      window.location.href = result.checkout_url;
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Payment could not start");
      setBusy(false);
    }
  };

  const requestInspection = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/houses/${house.id}/inspections/`, { method: "POST" });
      setMessage("Inspection requested. The landlord will confirm a time.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not request an inspection");
    } finally {
      setBusy(false);
    }
  };

  const toggleSave = async () => {
    setBusy(true);
    try {
      if (house.saved) await api(`/api/houses/${house.id}/save/`, { method: "DELETE" });
      else await api(`/api/houses/${house.id}/save/`, { method: "POST" });
      load();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not update saved homes");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_320px] sm:px-6">
        <div>
          <div className="card overflow-hidden">
            <div className="aspect-[16/10] bg-stone-100">
              {active ? (
                <img src={active.url} alt={active.room_label} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-stone-400">No photos yet</div>
              )}
            </div>
            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {photos.map((item, index) => (
                  <button key={item.id} type="button" onClick={() => setPhoto(index)} className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border ${index === photo ? "border-brand-500" : "border-transparent"}`}>
                    <img src={item.url} alt={item.room_label} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <StatusBadge status={house.house_status} />
            {house.platform_verified && (
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-900" title="Identity, physical inspection and location confirmed by HouseHunt">
                Verified by platform
              </span>
            )}
            <span className="text-sm text-stone-500">{house.category?.name}</span>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">{house.title}</h1>
          <p className="mt-2 flex items-center gap-1 text-stone-500">
            <MapPin className="h-4 w-4" />
            {house.location_text}, {house.city}
          </p>
          <p className="mt-6 whitespace-pre-wrap leading-relaxed text-stone-700">{house.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div className="card p-4">
              <dt className="text-stone-500">Vacant space</dt>
              <dd className="text-lg font-semibold">{house.vacant_space}</dd>
            </div>
            <div className="card p-4">
              <dt className="text-stone-500">Tenancy</dt>
              <dd className="text-lg font-semibold">{house.tenancy_period_months} months</dd>
            </div>
            <div className="card p-4">
              <dt className="text-stone-500">Landlord</dt>
              <dd className="text-lg font-semibold">{house.landlord_name}</dd>
            </div>
          </dl>
          {house.videos.filter((video) => video.url).length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-semibold">Videos</h2>
              <div className="mt-3 grid gap-4">
                {house.videos.filter((video) => video.url).map((video) => (
                  <figure key={video.id}>
                    <video src={video.url ?? undefined} controls className="w-full rounded-xl bg-black" />
                    <figcaption className="mt-1 text-sm text-stone-500">{video.area_label}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
          {house.renovations.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-semibold">Renovation updates</h2>
              <ul className="mt-3 space-y-3">
                {house.renovations.map((item) => (
                  <li key={item.id} className="card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium">{item.area_label}</p>
                      <span className="text-sm text-brand-600">{item.percent_complete}%</span>
                    </div>
                    {item.note && <p className="mt-1 text-sm text-stone-600">{item.note}</p>}
                    <p className="mt-1 text-xs text-stone-400">{formatWhen(item.created_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="h-fit card p-5 lg:sticky lg:top-24">
          <p className="text-3xl font-bold text-brand-500">{formatNaira(house.annual_rent_kobo)}</p>
          <p className="text-sm text-stone-500">yearly rent, paid in full to the landlord</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>Annual rent</dt>
              <dd>{formatNaira(house.annual_rent_kobo)}</dd>
            </div>
            <div className="flex justify-between text-stone-500">
              <dt>Agency fee</dt>
              <dd>₦0</dd>
            </div>
            <div className="flex justify-between">
              <dt>Agreement fee</dt>
              <dd>{formatNaira(house.agreement_fee_kobo ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Legal fee</dt>
              <dd>{formatNaira(house.legal_fee_kobo ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Caution fee (refundable)</dt>
              <dd>{formatNaira(house.caution_fee_kobo ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Service charge</dt>
              <dd>{formatNaira(house.service_charge_kobo ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Platform charge ({feePercent}%)</dt>
              <dd>{formatNaira(house.fee_kobo)}</dd>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2 font-semibold">
              <dt>Move-in total</dt>
              <dd>{formatNaira(house.move_in_total_kobo ?? house.total_kobo)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-stone-500">Pay rent plus the platform fee with Bachs. HouseHunt holds the rent until an admin releases it to the landlord.</p>
          {message && <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm">{message}</p>}
          <div className="mt-4 space-y-2">
            {user?.role === "tenant" ? (
              <>
                <button className="btn-primary w-full" disabled={busy} onClick={payWithBachs}>
                  Pay with Bachs
                </button>
                <button className="btn-secondary w-full" disabled={busy} onClick={requestInspection}>
                  Request inspection
                </button>
              </>
            ) : user ? (
              <p className="text-sm text-stone-500">Tenants pay and request an inspection from their own account.</p>
            ) : (
              <Link href={`/login?next=/houses/${house.id}`} className="btn-primary w-full">
                Sign in to pay or inspect
              </Link>
            )}
            {user && (
              <button className="btn-secondary w-full" disabled={busy} onClick={toggleSave}>
                <Heart className={`h-4 w-4 ${house.saved ? "fill-brand-500 text-brand-500" : ""}`} />
                {house.saved ? "Saved" : "Save home"}
              </button>
            )}
          </div>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
