"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Home, KeyRound, MapPin, Percent, Search, ShieldCheck, Sparkles } from "lucide-react";
import { AddressInput, type SelectedPlace } from "@/components/address-input";
import { SiteFooter, SiteHeader } from "@/components/shell";
import { HouseCard } from "@/components/house-card";
import { api, asList } from "@/lib/api";
import type { Category, House, Paginated } from "@/lib/types";

const icons: Record<string, typeof Home> = {
  "self-contain": Home,
  duplex: Home,
  shop: KeyRound,
};

export function HomePage() {
  const router = useRouter();
  const [city, setCity] = useState("");
  const [place, setPlace] = useState<SelectedPlace | null>(null);
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [houses, setHouses] = useState<House[]>([]);

  useEffect(() => {
    api<Category[]>("/api/categories/").then(setCategories).catch(() => setCategories([]));
    api<Paginated<House>>("/api/houses/?page_size=4")
      .then((data) => setHouses(asList(data)))
      .catch(() => setHouses([]));
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(234,88,12,0.12),transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-brand-500/20 bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              No agents. No hidden fees.
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-6xl">
              Your home at a <span className="text-brand-500">pocket friendly</span> price
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-stone-600">
              Pay the landlord&apos;s real price plus a flat, visible 15% fee. No agents, no inflated rents, no surprises.
              Tour homes and pay securely through escrow.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="btn-primary px-5 py-3 text-base">
                Find a home <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/signup" className="btn-secondary px-5 py-3 text-base">
                List your property
              </Link>
            </div>
            <div className="mt-10 grid max-w-2xl gap-4 sm:grid-cols-3">
              {[
                { icon: Percent, label: "Flat 15% fee", sub: "Paid by the tenant, shown upfront" },
                { icon: ShieldCheck, label: "Escrow protected", sub: "Funds held until move-in" },
                { icon: MapPin, label: "Verified listings", sub: "Admin-approved properties" },
              ].map((item) => (
                <div key={item.label} className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-500">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="text-xs text-stone-500">{item.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto -mt-4 max-w-7xl px-4 sm:px-6">
        <form
          className="card grid gap-3 p-4 shadow-lg sm:grid-cols-[1fr_1fr_auto] sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            const params = new URLSearchParams();
            const chosenCity = place?.city || city.trim();
            const area = place && place.area && place.area !== place.city ? place.area : "";
            if (chosenCity) params.set("city", chosenCity);
            const keyword = query.trim() || area;
            if (keyword) params.set("q", keyword);
            router.push(`/search?${params.toString()}`);
          }}
        >
          <label className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2.5">
            <MapPin className="h-4 w-4 text-stone-400" />
            <AddressInput
              className="w-full bg-transparent text-sm outline-none"
              placeholder="Where do you want to live? e.g. Lekki, Lagos"
              aria-label="Where do you want to live?"
              value={city}
              onValueChange={(value) => {
                setCity(value);
                setPlace(null);
              }}
              onPlace={(selection) => {
                setCity(selection.label);
                setPlace(selection);
              }}
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2.5">
            <Home className="h-4 w-4 text-stone-400" />
            <input
              className="w-full bg-transparent text-sm outline-none"
              placeholder="House type or keyword"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button className="btn-primary" type="submit">
            <Search className="h-4 w-4" /> Search
          </button>
        </form>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Browse by category</h2>
            <p className="mt-1 text-stone-500">Find the space that fits your life</p>
          </div>
          <Link href="/categories" className="hidden text-sm font-medium text-brand-500 sm:block">
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((category) => {
            const Icon = icons[category.slug] ?? Building2;
            return (
              <Link
                key={category.id}
                href={`/categories/${category.slug}`}
                className="card flex flex-col items-center gap-3 p-5 transition hover:border-brand-500 hover:shadow-md"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-500">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="text-center text-sm font-medium">{category.name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {houses.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
          <h2 className="mb-6 text-2xl font-bold tracking-tight">Available now</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {houses.map((house) => (
              <HouseCard key={house.id} house={house} />
            ))}
          </div>
        </section>
      )}

      <section className="border-y border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">How HouseHunt NG works</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-stone-500">
            We sit between you and the landlord. No agents, no inflated prices.
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              ["01", "Discover and tour", "Browse verified listings, photos and landlord videos of the vacant space."],
              ["02", "Sign and pay securely", "Sign the tenancy agreement and pay rent plus a flat 15% fee into escrow."],
              ["03", "Move in", "Confirm move-in and we release the landlord's rent. The fee is all you pay us."],
            ].map(([step, title, desc]) => (
              <article key={step} className="card p-6">
                <span className="text-3xl font-bold text-brand-500/30">{step}</span>
                <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-stone-500">{desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl bg-brand-500 px-8 py-12 text-center text-white">
          <h2 className="text-2xl font-bold sm:text-3xl">Ready to find your next home?</h2>
          <p className="mx-auto mt-2 max-w-xl text-orange-50">Join HouseHunt NG today and skip the agents entirely.</p>
          <Link href="/signup" className="btn mt-6 bg-white text-brand-700 hover:bg-orange-50">
            Create your free account <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
