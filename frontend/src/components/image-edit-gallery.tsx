"use client";

import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Info,
  Layers,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { useI18n } from "@/components/i18n-provider";
import { LocalizedLink } from "@/components/locale-link";
import { mediaUrl } from "@/lib/api";
import { interpolate } from "@/lib/i18n";
import type { ImageEditItem, ImageEditStyle } from "@/lib/types";

export function ImageEditGallery({
  items,
  styles,
}: {
  items: ImageEditItem[];
  styles: ImageEditStyle[];
}) {
  const { dict, locale } = useI18n();
  const g = dict.gallery;

  const [query, setQuery] = useState("");
  const [style, setStyle] = useState("all");
  const [selected, setSelected] = useState<ImageEditItem | null>(null);
  const [activeImage, setActiveImage] = useState(0);

  const styleLabel = (entry: ImageEditStyle) =>
    locale === "en" ? entry.label_en : entry.label;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (style !== "all" && item.style_family !== style) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.description ?? "",
        item.model ?? "",
        item.style_family,
        item.style_family_en,
        item.positive_prompt,
        item.negative_prompt ?? "",
        ...item.tags.map((tag) => tag.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query, style]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [selected]);

  function open(item: ImageEditItem) {
    setActiveImage(0);
    setSelected(item);
  }

  function reset() {
    setQuery("");
    setStyle("all");
  }

  const hasFilters = query !== "" || style !== "all";
  const imageCount = items.reduce((sum, item) => sum + item.images.length, 0);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-surface/50 px-6 py-10 sm:px-10 lg:px-12 lg:py-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/4 h-64 w-64 rounded-full bg-mint/10 blur-3xl" />
        <div className="relative max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
            <ImageIcon className="h-3.5 w-3.5" />
            {g.badge}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {g.titleLead}
            <span className="text-gradient">{g.titleAccent}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-sm leading-7 text-muted sm:text-base">
            {g.description}
          </p>

          <div className="mt-8 flex flex-wrap gap-3 text-xs">
            <Stat
              icon={<Sparkles className="h-4 w-4" />}
              value={String(items.length)}
              label={g.statPrompts}
            />
            <Stat
              icon={<ImageIcon className="h-4 w-4" />}
              value={String(imageCount)}
              label={g.statImages}
            />
            <Stat
              icon={<Layers className="h-4 w-4" />}
              value={String(styles.length)}
              label={g.statStyles}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-surface/40 p-4 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={g.searchPlaceholder}
              className="w-full rounded-xl border border-border/80 bg-background/60 py-2.5 pl-9 pr-3 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-accent/60"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-3 py-2 text-xs text-muted">
              <Layers className="h-3.5 w-3.5" />
              <span className="sr-only">{g.filterStyle}</span>
              <select
                value={style}
                onChange={(event) => setStyle(event.target.value)}
                className="bg-transparent text-xs text-foreground outline-none"
              >
                <option value="all">{`${g.filterStyle} · ${g.all}`}</option>
                {styles.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {`${styleLabel(entry)} (${entry.count})`}
                  </option>
                ))}
              </select>
            </label>

            {hasFilters ? (
              <button
                type="button"
                onClick={reset}
                className="rounded-xl border border-border/80 px-3 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-foreground"
              >
                {g.reset}
              </button>
            ) : null}
          </div>
        </div>

        <p className="text-xs text-muted">
          {interpolate(g.showing, { count: filtered.length })}
        </p>

        {filtered.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((item) => (
              <GalleryCard
                key={item.id}
                item={item}
                onOpen={() => open(item)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border/80 bg-surface/30 py-16 text-center">
            <Search className="mx-auto h-8 w-8 text-muted/50" />
            <h3 className="mt-4 text-sm font-medium">{g.noMatch}</h3>
            <p className="mt-1 text-xs text-muted">{g.noMatchHint}</p>
            <button
              type="button"
              onClick={reset}
              className="mt-4 rounded-xl border border-border/80 px-4 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-foreground"
            >
              {g.reset}
            </button>
          </div>
        )}
      </section>

      {selected ? (
        <GalleryDrawer
          item={selected}
          activeImage={activeImage}
          onActiveImage={setActiveImage}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-background/30 px-3 py-2.5">
      <span className="text-accent">{icon}</span>
      <span className="font-mono text-sm font-semibold text-foreground">
        {value}
      </span>
      <span className="text-muted">{label}</span>
    </div>
  );
}

function GalleryCard({
  item,
  onOpen,
}: {
  item: ImageEditItem;
  onOpen: () => void;
}) {
  const { dict, locale } = useI18n();
  const g = dict.gallery;
  const cover = mediaUrl(item.images[0]?.url ?? null);

  return (
    <article className="group">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left"
        aria-label={`${g.viewPrompt}: ${item.title}`}
      >
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-border/80 bg-surface-2/60 transition duration-300 group-hover:border-accent/50 group-hover:shadow-xl group-hover:shadow-accent/10">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={item.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center gap-2 text-muted/50">
              <ImageIcon className="h-8 w-8" />
              <span className="text-[10px]">{g.noImage}</span>
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

          <span className="absolute left-2.5 top-2.5 rounded-md border border-white/10 bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
            {item.model ?? "I2E"}
          </span>

          {item.images.length > 0 ? (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10px] text-white backdrop-blur">
              <ImageIcon className="h-3 w-3" />
              {item.images.length}
            </span>
          ) : null}

          <span className="absolute bottom-0 left-0 right-0 p-3">
            <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-white">
              {item.title}
            </span>
            <span className="mt-1 line-clamp-1 text-[10px] text-white/70">
              {locale === "en"
                ? item.style_family_en
                : item.style_family}
            </span>
          </span>
        </div>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 px-0.5 text-[10px] text-muted">
        {item.tags.slice(0, 3).map((tag) => (
          <span
            key={tag.id}
            className="rounded-md bg-surface-2/80 px-1.5 py-0.5"
          >
            #{tag.name}
          </span>
        ))}
      </div>
      <p className="mt-1 px-0.5 text-[10px] text-muted/70">{g.hoverHint}</p>
    </article>
  );
}

function GalleryDrawer({
  item,
  activeImage,
  onActiveImage,
  onClose,
}: {
  item: ImageEditItem;
  activeImage: number;
  onActiveImage: (index: number) => void;
  onClose: () => void;
}) {
  const { dict, locale } = useI18n();
  const g = dict.gallery;
  const images = item.images.map((asset) => mediaUrl(asset.url));
  const current = images[activeImage] ?? null;
  const aspectRatio =
    typeof item.params.aspect_ratio === "string"
      ? item.params.aspect_ratio
      : null;

  function step(delta: number) {
    if (images.length === 0) return;
    onActiveImage((activeImage + delta + images.length) % images.length);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <button
        type="button"
        aria-label={g.closePanel}
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />

      <div className="scrollbar-thin relative h-full w-full max-w-2xl overflow-y-auto border-l border-border/80 bg-surface shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border/70 bg-surface/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-widest text-accent">
              {g.badge}
            </p>
            <h2 className="truncate text-base font-semibold">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={g.closePanel}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/80 text-muted transition hover:border-accent/40 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          <div>
            <div className="relative mx-auto max-w-[420px] overflow-hidden rounded-2xl border border-border/70 bg-surface-2/50">
              {current ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current}
                  alt={`${item.title} ${activeImage + 1}`}
                  className="mx-auto max-h-[520px] w-full object-contain"
                />
              ) : (
                <div className="grid aspect-[3/4] w-full place-items-center gap-2 text-muted/50">
                  <ImageIcon className="h-10 w-10" />
                  <span className="text-xs">{g.noImage}</span>
                </div>
              )}

              {images.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label={g.prevImage}
                    className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur transition hover:bg-accent"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label={g.nextImage}
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur transition hover:bg-accent"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur">
                    {interpolate(g.imageLabel, {
                      index: activeImage + 1,
                      count: images.length,
                    })}
                  </span>
                </>
              ) : null}
            </div>

            {images.length > 1 ? (
              <div className="mt-3 flex justify-center gap-2">
                {images.map((url, index) => (
                  <button
                    key={`${url}-${index}`}
                    type="button"
                    onClick={() => onActiveImage(index)}
                    className={`h-14 w-11 overflow-hidden rounded-lg border transition ${
                      index === activeImage
                        ? "border-accent"
                        : "border-border/70 opacity-60 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url ?? ""}
                      alt={`${item.title} ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MetaBox
              label={g.styleFamily}
              value={
                locale === "en" ? item.style_family_en : item.style_family
              }
            />
            <MetaBox label={g.model} value={item.model ?? g.unspecified} />
            <MetaBox label={g.aspectRatio} value={aspectRatio ?? g.unspecified} />
            <MetaBox
              label={g.promptLength}
              value={`${item.prompt_length} ${g.chars}`}
            />
          </div>

          {item.description ? (
            <p className="text-sm leading-7 text-muted">{item.description}</p>
          ) : null}

          <div className="rounded-xl border border-accent/25 bg-accent/5 p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium text-accent">
              <Info className="h-3.5 w-3.5" />
              {g.usageTitle}
            </p>
            <p className="mt-1.5 text-xs leading-6 text-muted">
              {g.usageHint}
            </p>
          </div>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-medium">
                <Copy className="h-4 w-4 text-accent" />
                {g.positivePrompt}
              </h3>
              <CopyButton text={item.positive_prompt} label={g.copyPrompt} />
            </div>
            <pre className="scrollbar-thin max-h-80 overflow-auto rounded-xl border border-border/70 bg-background/60 p-4 font-mono text-[12px] leading-6 whitespace-pre-wrap break-words text-foreground/90">
              {item.positive_prompt || g.emptyPrompt}
            </pre>
          </section>

          {item.negative_prompt ? (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium">
                  <X className="h-4 w-4 text-amber-300" />
                  {g.negativePrompt}
                </h3>
                <CopyButton
                  text={item.negative_prompt}
                  label={g.copyNegative}
                />
              </div>
              <pre className="scrollbar-thin max-h-40 overflow-auto rounded-xl border border-border/70 bg-background/60 p-4 font-mono text-[12px] leading-6 whitespace-pre-wrap break-words text-foreground/90">
                {item.negative_prompt}
              </pre>
            </section>
          ) : null}

          {item.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="rounded-full border border-border/60 px-2.5 py-1 text-[11px] text-muted"
                >
                  #{tag.name}
                </span>
              ))}
            </div>
          ) : null}

          <LocalizedLink
            href={`/prompts/${item.slug}`}
            className="flex items-center justify-center gap-2 rounded-xl border border-border/80 px-4 py-2.5 text-sm text-muted transition hover:border-accent/40 hover:text-foreground"
          >
            {g.openDetail}
            <ArrowUpRight className="h-4 w-4" />
          </LocalizedLink>
          <p className="text-center text-[11px] text-muted">
            {g.relatedHint}
          </p>
        </div>
      </div>
    </div>
  );
}

function MetaBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/40 px-3 py-2">
      <p className="text-[10px] text-muted">{label}</p>
      <p className="mt-0.5 truncate text-xs font-medium text-foreground">
        {value || "—"}
      </p>
    </div>
  );
}
