import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/shell";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-4 text-center">
        <p className="text-sm font-medium text-brand-500">404</p>
        <h1 className="mt-2 text-3xl font-bold">We couldn&apos;t find that page</h1>
        <Link href="/" className="btn-primary mt-6">
          Back home
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
