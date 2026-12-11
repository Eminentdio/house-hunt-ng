"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/shell";
import { api } from "@/lib/api";
import type { Category } from "@/lib/types";

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Category[]>("/api/categories/")
      .then(setCategories)
      .catch(() => setError("We couldn't load categories. Please try again later."));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Browse by category</h1>
        <p className="mb-6 mt-1 text-stone-500">Verified houses from landlords directly. No agents.</p>
        {error && (
          <p role="alert" className="py-10 text-center text-red-700">
            {error}
          </p>
        )}
        {!categories && !error && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton h-40" />
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {categories?.map((category) => (
            <Link key={category.id} href={`/categories/${category.slug}`} className="card overflow-hidden transition hover:border-brand-500 hover:shadow-md">
              <div className="flex h-28 items-center justify-center overflow-hidden bg-gradient-to-br from-orange-100 to-orange-200 sm:h-36">
                {category.cover_image_url ? (
                  <img src={category.cover_image_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Building2 className="h-10 w-10 text-brand-600" />
                )}
              </div>
              <div className="p-4">
                <p className="font-semibold">{category.name}</p>
                <p className="text-sm text-stone-500">{category.house_count} available</p>
              </div>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
