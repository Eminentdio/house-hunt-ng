import { Suspense } from "react";
import { HouseEditor } from "@/components/house-editor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-500">Loading…</p>}>
      <HouseEditor houseId={id} />
    </Suspense>
  );
}
