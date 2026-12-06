import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getCatalogFormOptions, getAttributeOptions, getProductForEdit } from "@/lib/admin/queries";
import { ProductForm } from "@/components/admin/product/product-form";

export const metadata: Metadata = { title: "পণ্য সম্পাদনা" };
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditProductPage({ params }: PageProps) {
  const { id } = await params;
  const staff = await requireStaff(`/admin/products/${id}/edit`);

  const [product, options, attributes] = await Promise.all([
    getProductForEdit(id),
    getCatalogFormOptions(),
    getAttributeOptions(),
  ]);

  if (!product) notFound();

  return (
    <ProductForm
      categories={options.categories}
      brands={options.brands}
      attributes={attributes}
      initial={product}
      canWrite={hasPermission(staff, "products.write")}
    />
  );
}
