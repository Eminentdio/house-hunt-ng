const tones: Record<string, string> = {
  approved: "bg-green-100 text-green-800",
  verified: "bg-green-100 text-green-800",
  available: "bg-green-100 text-green-800",
  draft: "bg-stone-100 text-stone-700",
  pending: "bg-amber-100 text-amber-900",
  pending_admin: "bg-amber-100 text-amber-900",
  processing: "bg-sky-100 text-sky-800",
  paid: "bg-green-100 text-green-800",
  pending_review: "bg-amber-100 text-amber-900",
  incomplete: "bg-stone-200 text-stone-700",
  rejected: "bg-red-100 text-red-800",
  rented: "bg-stone-200 text-stone-700",
  under_renovation: "bg-amber-100 text-amber-900",
  scheduled: "bg-sky-100 text-sky-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-stone-200 text-stone-600",
};

export function StatusBadge({ status }: { status: string }) {
  const label = status.replaceAll("_", " ");
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${tones[status] ?? "bg-stone-100 text-stone-700"}`}>
      {label}
    </span>
  );
}
