import { Suspense } from "react";
import { LandlordDashboard } from "@/components/landlord-dashboard";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-500">Loading…</p>}>
      <LandlordDashboard />
    </Suspense>
  );
}
