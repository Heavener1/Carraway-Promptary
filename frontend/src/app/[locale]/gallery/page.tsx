import type { Metadata } from "next";

import { ImageEditGallery } from "@/components/image-edit-gallery";
import { getDictionary, type Locale } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { localeAlternates } from "@/lib/i18n/seo";
import { serverFetch } from "@/lib/server-api";
import type { ImageEditListResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  return {
    title: dict.gallery.metaTitle,
    description: dict.gallery.metaDescription,
    alternates: localeAlternates(locale, "/gallery"),
  };
}

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  void locale;

  const data = await serverFetch<ImageEditListResponse>("/api/v1/image-edit").catch(
    (): ImageEditListResponse => ({ items: [], total: 0, styles: [] }),
  );

  return <ImageEditGallery items={data.items} styles={data.styles} />;
}
