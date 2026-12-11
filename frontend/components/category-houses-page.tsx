"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HouseCard } from "@/components/house-card";
import { SiteFooter, SiteHeader } from "@/components/shell";
import { api, asList } from "@/lib/api";
import type { Category, House, Paginated } from "@/lib/types";

export function CategoryHousesPage({ slug }: { slug: string }) {
  const [category, setCategory] = useState<Category | null>(null);
  const [houses, setHouses] = useState<House[] | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api<Category>(`/api/categories/${slug}/`)
      .then(setCategory)
      .catch(() => setMissing(true));
    api<Paginated<House>>(`/api/houses/?category=${encodeURIComponent(slug)}&page_size=48`)
      .then((data) => setHouses(asList(data)))
      .catch(() => setHouses([]));
  }, [slug]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        <Link href="/categories" className="text-sm text-stone-500 hover:text-brand-500">
          ← All categories
        </Link>
        <h1 className="mb-6 mt-1 text-3xl font-bold tracking-tight">
          {category?.name ?? (missing ? "Category not found" : "")}
        </h1>
        {!houses && <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="skeleton h-60" />)}</div>}
        {houses && houses.length === 0 && category && (
          <p className="py-10 text-center text-stone-500">No houses in this category yet. Check back soon.</p>
        )}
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
