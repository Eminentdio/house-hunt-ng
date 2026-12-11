import Link from "next/link";
import { Home, MapPin } from "lucide-react";
import { formatNaira } from "@/lib/format";
import type { House } from "@/lib/types";

export function coverPhoto(house: Pick<House, "media">) {
  return [...(house.media ?? [])]
    .filter((item) => item.kind === "photo" && item.url)
    .sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
}

export function HouseCard({ house }: { house: House }) {
  const cover = coverPhoto(house);
  return (
    <Link href={`/houses/${house.id}`} className="card overflow-hidden shadow-sm transition hover:border-brand-500 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-stone-100">
        {cover ? (
          <img src={cover} alt={house.title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-stone-400">
            <Home className="h-10 w-10" />
          </div>
        )}
        {house.house_status === "under_renovation" && (
          <span className="absolute left-2 top-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-medium text-white">
            Renovation in progress
          </span>
        )}
      </div>
      <div className="space-y-1 p-3">
        <p className="flex items-center gap-1 text-sm text-stone-500">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {house.location_text}, {house.city}
          </span>
        </p>
        <p className="text-lg font-bold text-brand-500">
          {formatNaira(house.annual_rent_kobo)}
          <span className="text-xs font-normal text-stone-500"> / year</span>
        </p>
        <p className="truncate text-sm font-medium">{house.title}</p>
      </div>
    </Link>
  );
}
