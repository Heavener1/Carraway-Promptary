import type { Metadata } from "next";

import { DanceLibrary } from "@/components/dance-library";
import { getDictionary, type Locale } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { localeAlternates } from "@/lib/i18n/seo";
import { serverFetch } from "@/lib/server-api";
import type { DanceListResponse } from "@/lib/types";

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
    title: dict.dance.metaTitle,
    description: dict.dance.metaDescription,
    alternates: localeAlternates(locale, "/dance"),
  };
}

export default async function DancePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  // Locale is validated here so an unsupported prefix falls back consistently
  // with the rest of the site; the dictionary lives client-side in DanceLibrary.
  void locale;

  const data = await serverFetch<DanceListResponse>("/api/v1/dance").catch(
    (): DanceListResponse => ({ items: [], total: 0 }),
  );

  return <DanceLibrary items={data.items} />;
}
