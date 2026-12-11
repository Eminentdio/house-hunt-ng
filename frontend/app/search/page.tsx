import { Suspense } from "react";
import { SearchPage } from "@/components/search-page";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-500">Loading…</p>}>
      <SearchPage />
    </Suspense>
  );
}
