import { HousePage } from "@/components/house-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HousePage id={id} />;
}
