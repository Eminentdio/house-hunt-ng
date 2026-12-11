"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HouseCard } from "@/components/house-card";
import { SiteFooter, SiteHeader } from "@/components/shell";
import { api, asList } from "@/lib/api";
import type { House, Paginated } from "@/lib/types";

export function SearchPage() {
  const params = useSearchParams();
  const city = params.get("city") ?? "";
  const query = params.get("q") ?? "";
  const rentMin = params.get("rent_min") ?? "";
  const rentMax = params.get("rent_max") ?? "";
  const [houses, setHouses] = useState<House[] | null>(null);

  useEffect(() => {
    const search = new URLSearchParams();
    if (city) search.set("city", city);
    if (query) search.set("q", query);
    if (rentMin) search.set("rent_min_kobo", String(Number(rentMin) * 100));
    if (rentMax) search.set("rent_max_kobo", String(Number(rentMax) * 100));
    search.set("page_size", "48");
    api<Paginated<House>>(`/api/houses/?${search.toString()}`)
      .then((data) => setHouses(asList(data)))
      .catch(() => setHouses([]));
  }, [city, query, rentMin, rentMax]);

  const label = [query, city].filter(Boolean).join(" in ") || "all listings";

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Search</h1>
        <p className="mb-6 mt-1 text-stone-500">Showing {label}</p>
        {!houses && <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="skeleton h-60" />)}</div>}
        {houses && houses.length === 0 && <p className="py-10 text-center text-stone-500">No matching houses yet.</p>}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {houses?.map((house) => (
            <HouseCard key={house.id} house={house} />
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
