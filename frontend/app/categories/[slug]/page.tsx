import { CategoryHousesPage } from "@/components/category-houses-page";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CategoryHousesPage slug={slug} />;
}
