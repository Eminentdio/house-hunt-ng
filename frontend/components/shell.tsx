"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Home, LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { dashboardPath, useAuth } from "@/lib/auth";

export function SiteHeader() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
            <Home className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">HouseHunt NG</span>
        </Link>
        <nav className="hidden items-center gap-2 sm:flex">
          <Link href="/categories" className="btn-ghost">
            Browse
          </Link>
          {user ? (
            <Link href={dashboardPath(user.role)} className="btn-primary">
              Dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">
                Sign in
              </Link>
              <Link href="/signup" className="btn-primary">
                Get started
              </Link>
            </>
          )}
        </nav>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="secondary" size="icon" className="sm:hidden" aria-label="Open menu">
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent aria-label="Site menu">
            <nav className="mt-10 flex flex-col gap-2">
              <Link href="/categories" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent">
                Browse
              </Link>
              {user ? (
                <Link href={dashboardPath(user.role)} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent">
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link href="/login" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent">
                    Sign in
                  </Link>
                  <Link href="/signup" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent">
                    Get started
                  </Link>
                </>
              )}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-stone-200">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-8 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
            <Home className="h-4 w-4" />
          </span>
          HouseHunt NG
        </div>
        <p className="text-sm text-stone-500">Your home at a pocket friendly price.</p>
      </div>
    </footer>
  );
}

export function DashboardHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
            <Home className="h-5 w-5" />
          </span>
          <span className="hidden sm:inline">HouseHunt NG</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/categories" className="btn-ghost">
            Browse
          </Link>
          <button
            className="btn-secondary"
            onClick={() => {
              logout();
              router.push("/");
            }}
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1 text-stone-500">
          {subtitle}
          {user ? ` · ${user.full_name}` : ""}
        </p>
      </div>
    </header>
  );
}

export function Spinner() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
    </div>
  );
}
