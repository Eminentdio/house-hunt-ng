"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Home, LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { dashboardPath, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  activeWhen?: (pathname: string, tab: string) => boolean;
}

export function DashboardFrame({
  title,
  description,
  nav,
  children,
}: {
  title: string;
  description: string;
  nav: NavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab") ?? "";
  const router = useRouter();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, tab]);

  const active = (item: NavItem) => {
    if (item.activeWhen) return item.activeWhen(pathname, tab);
    const [path, query] = item.href.split("?");
    if (path !== pathname) return false;
    const expected = new URLSearchParams(query ?? "").get("tab") ?? "";
    return expected === tab;
  };

  const links = (
    <nav className="space-y-1">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium",
            active(item) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          {item.icon}
          {item.label}
        </Link>
      ))}
    </nav>
  );

  const signOut = (
    <Button
      variant="ghost"
      className="w-full justify-start"
      onClick={() => {
        logout();
        router.push("/");
      }}
    >
      <LogOut className="h-4 w-4" />
      Sign out
    </Button>
  );

  return (
    <div className="min-h-screen bg-muted/40 md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="hidden border-r bg-card md:flex md:min-h-screen md:flex-col">
        <Link href={dashboardPath(user?.role)} className="flex items-center gap-2 px-4 py-5 font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Home className="h-5 w-5" />
          </span>
          HouseHunt NG
        </Link>
        <div className="flex-1 px-3">{links}</div>
        <div className="border-t p-3">
          <p className="mb-2 truncate px-3 text-xs text-muted-foreground">{user?.full_name}</p>
          {signOut}
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="secondary" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent aria-label="Dashboard menu">
              <Link href={dashboardPath(user?.role)} className="mb-6 mt-6 flex items-center gap-2 font-bold">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Home className="h-4 w-4" />
                </span>
                HouseHunt NG
              </Link>
              {links}
              <div className="mt-6 border-t pt-3">{signOut}</div>
            </SheetContent>
          </Sheet>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight md:text-2xl">{title}</h1>
            <p className="truncate text-sm text-muted-foreground">{description}</p>
          </div>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
