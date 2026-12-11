"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { dashboardPath, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { Spinner } from "@/components/shell";

export function RequireAuth({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!roles.includes(user.role)) router.replace(dashboardPath(user.role));
  }, [loading, user, roles, router]);

  if (loading || !user || !roles.includes(user.role)) return <Spinner />;
  return <>{children}</>;
}
