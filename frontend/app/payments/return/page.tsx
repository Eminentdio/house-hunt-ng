import { Suspense } from "react";
import { PaymentReturn } from "@/components/payment-return";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted-foreground">Checking payment…</p>}>
      <PaymentReturn />
    </Suspense>
  );
}
