import type { Metadata } from "next";

import { requireStaff } from "@/lib/auth/rbac";
import { getCatalogFormOptions, getAttributeOptions } from "@/lib/admin/queries";
import { ProductForm } from "@/components/admin/product/product-form";

export const metadata: Metadata = { title: "নতুন পণ্য" };
export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  await requireStaff("/admin/products/new");
  const [options, attributes] = await Promise.all([getCatalogFormOptions(), getAttributeOptions()]);

  return (
    <ProductForm
      categories={options.categories}
      brands={options.brands}
      attributes={attributes}
      initial={null}
      canWrite={true}
    />
  );
}
