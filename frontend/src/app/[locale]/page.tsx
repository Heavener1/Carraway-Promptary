import { ArrowRight, ArrowUpRight, Film, Image as ImageIcon, Layers, Sparkles, Wand2 } from "lucide-react";
import type { Metadata } from "next";

import { LocalizedLink } from "@/components/locale-link";
import { PromptFeed } from "@/components/prompt-feed";
import { getDictionary, type Locale } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { localeAlternates } from "@/lib/i18n/seo";
import { serverFetch } from "@/lib/server-api";
import type { PromptListResponse, TagListResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return { alternates: localeAlternates(locale, "/") };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);

  const [initialData, initialTags] = await Promise.all([
    serverFetch<PromptListResponse>("/api/v1/prompts?limit=24").catch(() => ({
      items: [],
      next_cursor: null,
    })),
    serverFetch<TagListResponse>("/api/v1/tags?limit=24").catch(() => ({
      items: [],
    })),
  ]);

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-surface/50 px-6 py-12 sm:px-10 lg:px-14 lg:py-16">
        <div className="pointer-events-none absolute -right-28 -top-28 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-mint/10 blur-3xl" />

        <div className="relative max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            {dict.home.badge}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            {dict.home.titleLead}
            <span className="text-gradient">{dict.home.titleAccent}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-sm leading-7 text-muted sm:text-base">
            {dict.home.description}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <LocalizedLink
              href="/publish"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-accent-strong to-accent px-5 py-3 text-sm font-medium text-white shadow-lg shadow-accent/25 transition hover:brightness-110"
            >
              {dict.home.publishCta}
              <ArrowRight className="h-4 w-4" />
            </LocalizedLink>
            <a
              href="#feed"
              className="inline-flex items-center gap-2 rounded-xl border border-border/80 px-5 py-3 text-sm text-muted transition hover:border-accent/40 hover:text-foreground"
            >
              {dict.home.browseCta}
            </a>
          </div>

          <div className="mt-10 grid max-w-xl grid-cols-3 gap-3 text-xs text-muted">
            <Feature
              icon={<Wand2 className="h-4 w-4" />}
              label={dict.home.features.modes}
            />
            <Feature
              icon={<Layers className="h-4 w-4" />}
              label={dict.home.features.params}
            />
            <Feature
              icon={<Sparkles className="h-4 w-4" />}
              label={dict.home.features.curated}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          {dict.home.channels.eyebrow}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <ChannelCard
            href="/dance"
            icon={<Film className="h-5 w-5" />}
            title={dict.home.channels.danceTitle}
            description={dict.home.channels.danceDesc}
            cta={dict.home.channels.explore}
          />
          <ChannelCard
            href="/gallery"
            icon={<ImageIcon className="h-5 w-5" />}
            title={dict.home.channels.galleryTitle}
            description={dict.home.channels.galleryDesc}
            cta={dict.home.channels.explore}
          />
        </div>
      </section>

      <div id="feed" className="scroll-mt-24">
        <PromptFeed initialData={initialData} initialTags={initialTags.items} />
      </div>
    </div>
  );
}

function ChannelCard({
  href,
  icon,
  title,
  description,
  cta,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  cta: string;
}) {
  return (
    <LocalizedLink
      href={href}
      className="group flex items-start gap-4 rounded-2xl border border-border/70 bg-surface/40 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface/70"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          {title}
          <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:text-accent" />
        </span>
        <span className="mt-1 block text-xs leading-6 text-muted">
          {description}
        </span>
      </span>
      <span className="hidden shrink-0 self-center text-xs text-muted transition group-hover:text-accent sm:block">
        {cta} →
      </span>
    </LocalizedLink>
  );
}

function Feature({
  icon,
  label,
}: {
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-background/30 px-3 py-2.5">
      <span className="text-accent">{icon}</span>
      <span>{label}</span>
    </div>
  );
}
