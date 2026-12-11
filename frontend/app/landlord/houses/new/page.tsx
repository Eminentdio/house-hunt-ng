import { Suspense } from "react";
import { HouseEditor } from "@/components/house-editor";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-500">Loading…</p>}>
      <HouseEditor houseId={null} />
    </Suspense>
  );
}
