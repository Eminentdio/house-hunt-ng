"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { DashboardFrame } from "@/components/dashboard-frame";
import { landlordNav } from "@/components/dashboard-nav";
import { RequireAuth } from "@/components/require-auth";
import { AddressInput } from "@/components/address-input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { StatusBadge } from "@/components/status-badge";
import { ApiError, api } from "@/lib/api";
import { formatBytes, koboToNaira } from "@/lib/format";
import type { Category, House, PlatformConfig } from "@/lib/types";

const CITIES = ["Lagos", "Abuja", "Ibadan", "Port Harcourt", "Kano", "Ilorin", "Abeokuta", "Benin City", "Enugu", "Kaduna"];

interface Draft {
  title: string;
  description: string;
  category_id: string;
  location_text: string;
  city: string;
  lat: string;
  lng: string;
  vacant_space: string;
  house_status: string;
  rent_naira: string;
  agreement_fee_naira: string;
  legal_fee_naira: string;
  caution_fee_naira: string;
  service_charge_naira: string;
  tenancy_period_months: string;
  is_available: boolean;
}

const emptyDraft = (): Draft => ({
  title: "",
  description: "",
  category_id: "",
  location_text: "",
  city: "Lagos",
  lat: "",
  lng: "",
  vacant_space: "1",
  house_status: "available",
  rent_naira: "",
  agreement_fee_naira: "0",
  legal_fee_naira: "0",
  caution_fee_naira: "0",
  service_charge_naira: "0",
  tenancy_period_months: "12",
  is_available: true,
});

function Editor({ houseId }: { houseId: string | null }) {
  const router = useRouter();
  const [house, setHouse] = useState<House | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [config, setConfig] = useState<PlatformConfig | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [roomLabel, setRoomLabel] = useState("Exterior");
  const [kind, setKind] = useState("photo");
  const [areaLabel, setAreaLabel] = useState("Living room");

  const loadHouse = () => {
    if (!houseId) return;
    api<House>(`/api/me/houses/${houseId}/`).then((data) => {
      setHouse(data);
      setDraft({
        title: data.title,
        description: data.description,
        category_id: data.category_id,
        location_text: data.location_text,
        city: data.city,
        lat: data.lat?.toString() ?? "",
        lng: data.lng?.toString() ?? "",
        vacant_space: String(data.vacant_space),
        house_status: data.house_status,
        rent_naira: String(koboToNaira(data.annual_rent_kobo)),
        agreement_fee_naira: String(koboToNaira(data.agreement_fee_kobo ?? 0)),
        legal_fee_naira: String(koboToNaira(data.legal_fee_kobo ?? 0)),
        caution_fee_naira: String(koboToNaira(data.caution_fee_kobo ?? 0)),
        service_charge_naira: String(koboToNaira(data.service_charge_kobo ?? 0)),
        tenancy_period_months: String(data.tenancy_period_months),
        is_available: data.is_available,
      });
    });
  };

  useEffect(() => {
    api<Category[]>("/api/categories/").then(setCategories).catch(() => setCategories([]));
    api<PlatformConfig>("/api/config/").then(setConfig).catch(() => setConfig(null));
    loadHouse();
  }, [houseId]);

  const set = (key: keyof Draft, value: string | boolean) => setDraft((current) => ({ ...current, [key]: value }));
  const rate = config ? parseFloat(config.fee_rate) : 0.15;
  const rent = Number(draft.rent_naira);
  const extra =
    Number(draft.agreement_fee_naira || 0) +
    Number(draft.legal_fee_naira || 0) +
    Number(draft.caution_fee_naira || 0) +
    Number(draft.service_charge_naira || 0);
  const fee = Number.isFinite(rent) ? Math.round(rent * rate) : 0;
  const tenantTotal = Number.isFinite(rent) ? rent + fee + extra : 0;

  const submitForReview = async () => {
    if (!houseId) return;
    setError(null);
    try {
      await api(`/api/me/houses/${houseId}/submit/`, { method: "POST" });
      loadHouse();
      setMessage("Submitted for verification.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit");
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const payload = {
      title: draft.title,
      description: draft.description,
      category_id: draft.category_id,
      location_text: draft.location_text,
      city: draft.city,
      lat: draft.lat === "" ? null : Number(draft.lat),
      lng: draft.lng === "" ? null : Number(draft.lng),
      vacant_space: Number(draft.vacant_space),
      house_status: draft.house_status,
      rent_naira: Number(draft.rent_naira),
      agreement_fee_naira: Number(draft.agreement_fee_naira || 0),
      legal_fee_naira: Number(draft.legal_fee_naira || 0),
      caution_fee_naira: Number(draft.caution_fee_naira || 0),
      service_charge_naira: Number(draft.service_charge_naira || 0),
      tenancy_period_months: Number(draft.tenancy_period_months),
      is_available: draft.is_available,
    };
    try {
      if (!houseId) {
        const created = await api<House>("/api/me/houses/", { method: "POST", json: payload });
        router.replace(`/landlord/houses/${created.id}?tab=photos`);
        return;
      }
      const updated = await api<House>(`/api/me/houses/${houseId}/`, { method: "PATCH", json: payload });
      setHouse(updated);
      setMessage(updated.approval_status === "pending" && house?.approval_status === "approved"
        ? "Saved. Because price or location changed, this listing is back in review."
        : "Changes saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the listing");
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (file: File | null) => {
    if (!file || !houseId) return;
    const body = new FormData();
    body.append("file", file);
    body.append("room_label", roomLabel);
    body.append("kind", kind);
    try {
      await api(`/api/me/houses/${houseId}/media/`, { method: "POST", body });
      setMessage("Photo added.");
      loadHouse();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload the photo");
    }
  };

  const uploadVideo = async (file: File | null) => {
    if (!file || !houseId) return;
    const body = new FormData();
    body.append("file", file);
    body.append("area_label", areaLabel);
    try {
      await api(`/api/me/houses/${houseId}/videos/`, { method: "POST", body });
      setMessage("Video sent for review.");
      loadHouse();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload the video");
    }
  };

  const resubmit = async () => {
    if (!houseId) return;
    try {
      setHouse(await api<House>(`/api/me/houses/${houseId}/resubmit/`, { method: "POST" }));
      setMessage("Sent for review again.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not resubmit");
    }
  };

  const addRenovation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!houseId) return;
    const form = new FormData(event.currentTarget);
    try {
      await api(`/api/me/houses/${houseId}/renovations/`, {
        method: "POST",
        json: {
          area: form.get("area"),
          area_label: form.get("area_label"),
          percent_complete: Number(form.get("percent_complete")),
          note: form.get("note") || "",
        },
      });
      event.currentTarget.reset();
      loadHouse();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the update");
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
        <Link href="/landlord" className="text-sm text-muted-foreground hover:text-primary">
          ← My listings
        </Link>
        {house && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={house.approval_status} />
            {house.approval_status === "rejected" && <span className="text-sm text-red-700">Reason: {house.rejection_reason}</span>}
            {house.approval_status === "rejected" && (
              <button className="btn-secondary" onClick={resubmit}>
                I&apos;ve fixed it — resubmit
              </button>
            )}
          </div>
        )}
        {message && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <Accordion type="multiple" defaultValue={["details", "photos", "videos"]} className="mt-4 rounded-2xl border bg-card px-4">
        <AccordionItem value="details">
          <AccordionTrigger>Listing details</AccordionTrigger>
          <AccordionContent>
          <form onSubmit={save} className="space-y-4 pb-4">
            <label className="block text-sm font-medium">
              Listing title
              <input className="field mt-1.5" value={draft.title} onChange={(event) => set("title", event.target.value)} required minLength={5} />
            </label>
            <label className="block text-sm font-medium">
              Category
              <select className="field mt-1.5" value={draft.category_id} onChange={(event) => set("category_id", event.target.value)} required>
                <option value="">Choose a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Description
              <textarea className="field mt-1.5" rows={5} value={draft.description} onChange={(event) => set("description", event.target.value)} required minLength={20} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Street / area
                <AddressInput
                  className="field mt-1.5"
                  value={draft.location_text}
                  required
                  placeholder="Start typing an address"
                  onValueChange={(value) => set("location_text", value)}
                  onPlace={(place) => {
                    set("location_text", place.locationText);
                    if (place.city) set("city", place.city);
                    if (place.lat) set("lat", place.lat);
                    if (place.lng) set("lng", place.lng);
                  }}
                />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">Pick a suggestion to fill the city and map pin.</span>
              </label>
              <label className="block text-sm font-medium">
                City
                <input className="field mt-1.5" list="cities" value={draft.city} onChange={(event) => set("city", event.target.value)} required />
              </label>
              <datalist id="cities">
                {CITIES.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Latitude (optional)
                <input className="field mt-1.5" value={draft.lat} onChange={(event) => set("lat", event.target.value)} placeholder="6.5244" />
              </label>
              <label className="block text-sm font-medium">
                Longitude (optional)
                <input className="field mt-1.5" value={draft.lng} onChange={(event) => set("lng", event.target.value)} placeholder="3.3792" />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Yearly rent (₦)
              <input className="field mt-1.5" type="number" min={10000} step={1000} value={draft.rent_naira} onChange={(event) => set("rent_naira", event.target.value)} required />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Agreement fee (₦)
                <input className="field mt-1.5" type="number" min={0} value={draft.agreement_fee_naira} onChange={(event) => set("agreement_fee_naira", event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Legal fee (₦)
                <input className="field mt-1.5" type="number" min={0} value={draft.legal_fee_naira} onChange={(event) => set("legal_fee_naira", event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Caution fee (₦)
                <input className="field mt-1.5" type="number" min={0} value={draft.caution_fee_naira} onChange={(event) => set("caution_fee_naira", event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Service charge (₦)
                <input className="field mt-1.5" type="number" min={0} value={draft.service_charge_naira} onChange={(event) => set("service_charge_naira", event.target.value)} required />
              </label>
            </div>
            <p className="text-sm text-stone-600">
              You receive {draft.rent_naira ? `₦${Number(draft.rent_naira).toLocaleString("en-NG")}` : "the full rent"}. The tenant&apos;s move-in total is
              {tenantTotal ? ` ₦${tenantTotal.toLocaleString("en-NG")}` : " rent plus fees"} (includes {Math.round(rate * 100)}% platform charge
              {fee ? ` ₦${fee.toLocaleString("en-NG")}` : ""}).
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Vacant spaces
                <input className="field mt-1.5" type="number" min={0} value={draft.vacant_space} onChange={(event) => set("vacant_space", event.target.value)} required />
              </label>
              <label className="block text-sm font-medium">
                Tenancy (months)
                <input className="field mt-1.5" type="number" min={1} max={60} value={draft.tenancy_period_months} onChange={(event) => set("tenancy_period_months", event.target.value)} required />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Condition
              <select className="field mt-1.5" value={draft.house_status} onChange={(event) => set("house_status", event.target.value)}>
                <option value="available">Available</option>
                <option value="under_renovation">Under renovation</option>
                <option value="rented">Rented</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.is_available} onChange={(event) => set("is_available", event.target.checked)} />
              Show this listing when it is approved
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {houseId ? "Save changes" : "Save and add photos"}
              </button>
              {houseId && (house?.approval_status === "draft" || house?.approval_status === "rejected") && (
                <button type="button" className="btn-secondary" disabled={saving} onClick={submitForReview}>
                  Submit for verification
                </button>
              )}
            </div>
          </form>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="photos">
          <AccordionTrigger>Photos</AccordionTrigger>
          <AccordionContent>
          {house ? (
          <section className="space-y-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
              <label className="text-sm font-medium">
                Room
                <input className="field mt-1.5" value={roomLabel} onChange={(event) => setRoomLabel(event.target.value)} />
              </label>
              <label className="text-sm font-medium">
                Kind
                <select className="field mt-1.5" value={kind} onChange={(event) => setKind(event.target.value)}>
                  <option value="photo">Photo</option>
                  <option value="tour360">360° photo</option>
                </select>
              </label>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadPhoto(event.target.files?.[0] ?? null)} />
            </div>
            <ul className="grid grid-cols-2 gap-3">
              {house.media.map((item) => (
                <li key={item.id} className="overflow-hidden rounded-xl border border-stone-200">
                  <img src={item.url} alt={item.room_label} className="aspect-[4/3] w-full object-cover" />
                  <div className="flex items-center justify-between p-2 text-sm">
                    <span>
                      {item.room_label} · {item.kind}
                    </span>
                    <button
                      className="text-red-700"
                      onClick={async () => {
                        await api(`/api/me/houses/${house.id}/media/${item.id}/`, { method: "DELETE" });
                        loadHouse();
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          ) : (
            <p className="pb-4 text-sm text-muted-foreground">Save the listing first, then add photos.</p>
          )}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="videos">
          <AccordionTrigger>Videos and renovation</AccordionTrigger>
          <AccordionContent>
          {house ? (
          <section className="space-y-4 pb-4">
            <div className="card space-y-3 p-5">
              <p className="text-sm text-stone-500">
                Up to {config?.max_videos ?? 3} videos, {config?.max_video_size_mb ?? 150} MB each. Each one is reviewed before tenants can watch it.
              </p>
              <label className="block text-sm font-medium">
                Area
                <input className="field mt-1.5" value={areaLabel} onChange={(event) => setAreaLabel(event.target.value)} />
              </label>
              <input type="file" accept="video/*" onChange={(event) => uploadVideo(event.target.files?.[0] ?? null)} />
              <ul className="space-y-2">
                {house.videos.map((video) => (
                  <li key={video.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
                    <div>
                      <p className="font-medium">{video.area_label}</p>
                      <p className="text-xs text-stone-500">{formatBytes(video.size_bytes)}</p>
                    </div>
                    <StatusBadge status={video.status} />
                    <button
                      className="text-sm text-red-700"
                      onClick={async () => {
                        await api(`/api/me/houses/${house.id}/videos/${video.id}/`, { method: "DELETE" });
                        loadHouse();
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {house.house_status === "under_renovation" && (
              <form onSubmit={addRenovation} className="card space-y-3 p-5">
                <h2 className="font-semibold">Renovation update</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select className="field" name="area" defaultValue="house">
                    <option value="house">House</option>
                    <option value="room">Room</option>
                    <option value="apartment">Apartment</option>
                  </select>
                  <input className="field" name="area_label" placeholder="Area label" required />
                  <input className="field" name="percent_complete" type="number" min={0} max={100} placeholder="%" required />
                </div>
                <textarea className="field" name="note" rows={3} placeholder="What changed?" />
                <button className="btn-primary">Post update</button>
                <ul className="space-y-2 text-sm">
                  {house.renovations.map((item) => (
                    <li key={item.id}>
                      {item.area_label} — {item.percent_complete}% {item.note}
                    </li>
                  ))}
                </ul>
              </form>
            )}
          </section>
          ) : (
            <p className="pb-4 text-sm text-muted-foreground">Save the listing first, then add a video.</p>
          )}
          </AccordionContent>
        </AccordionItem>
        </Accordion>
    </div>
  );
}

export function HouseEditor({ houseId }: { houseId: string | null }) {
  return (
    <RequireAuth roles={["landlord"]}>
      <DashboardFrame
        title={houseId ? "Edit listing" : "New listing"}
        description="Tenants only see a listing after it is approved"
        nav={landlordNav}
      >
        <Editor houseId={houseId} />
      </DashboardFrame>
    </RequireAuth>
  );
}
