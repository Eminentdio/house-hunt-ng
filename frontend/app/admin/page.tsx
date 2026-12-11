import { Suspense } from "react";
import { AdminDashboard } from "@/components/admin-dashboard";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-500">Loading…</p>}>
      <AdminDashboard />
    </Suspense>
  );
}
