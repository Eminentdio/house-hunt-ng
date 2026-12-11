import { Suspense } from "react";
import { TenantDashboard } from "@/components/tenant-dashboard";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted-foreground">Loading…</p>}>
      <TenantDashboard />
    </Suspense>
  );
}
