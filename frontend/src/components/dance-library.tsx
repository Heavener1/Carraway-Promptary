"use client";

import {
  ArrowUpRight,
  Clock,
  Copy,
  Film,
  Info,
  Layers,
  Music2,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { useI18n } from "@/components/i18n-provider";
import { LocalizedLink } from "@/components/locale-link";
import { mediaUrl } from "@/lib/api";
import { interpolate } from "@/lib/i18n";
import type { DanceItem } from "@/lib/types";

type Variant = "i2va" | "t2va";

export function DanceLibrary({ items }: { items: DanceItem[] }) {
  const { dict } = useI18n();
  const d = dict.dance;

  const [query, setQuery] = useState("");
  const [posture, setPosture] = useState("all");
  const [shots, setShots] = useState("all");
  const [selected, setSelected] = useState<DanceItem | null>(null);
  const [variant, setVariant] = useState<Variant>("i2va");

  const postures = useMemo(
    () =>
      Array.from(
        new Set(items.map((item) => item.posture).filter((value) => !!value)),
      ).sort(),
    [items],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (posture !== "all" && item.posture !== posture) return false;
      if (shots === "single" && item.shot_count > 1) return false;
      if (shots === "multi" && item.shot_count <= 1) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.subtitle,
        item.description ?? "",
        item.structure,
        item.posture,
        ...item.tags.map((tag) => tag.name),
        ...item.timeline.map((entry) => `${entry.t} ${entry.a}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query, posture, shots]);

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

  function open(item: DanceItem) {
    setVariant("i2va");
    setSelected(item);
  }

  function reset() {
    setQuery("");
    setPosture("all");
    setShots("all");
  }

  const hasFilters = query !== "" || posture !== "all" || shots !== "all";

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-surface/50 px-6 py-10 sm:px-10 lg:px-12 lg:py-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/4 h-64 w-64 rounded-full bg-mint/10 blur-3xl" />
        <div className="relative max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
            <Film className="h-3.5 w-3.5" />
            {d.badge}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {d.titleLead}
            <span className="text-gradient">{d.titleAccent}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-sm leading-7 text-muted sm:text-base">
            {d.description}
          </p>

          <div className="mt-8 flex flex-wrap gap-3 text-xs">
            <Stat
              icon={<Film className="h-4 w-4" />}
              value={String(items.length)}
              label={d.statSamples}
            />
            <Stat
              icon={<Copy className="h-4 w-4" />}
              value={String(items.length * 2)}
              label={d.statVariants}
            />
            <Stat
              icon={<Sparkles className="h-4 w-4" />}
              value="MiniMax H3"
              label={d.statModel}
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
              placeholder={d.searchPlaceholder}
              className="w-full rounded-xl border border-border/80 bg-background/60 py-2.5 pl-9 pr-3 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-accent/60"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-3 py-2 text-xs text-muted">
              <Layers className="h-3.5 w-3.5" />
              <span className="sr-only">{d.filterPosture}</span>
              <select
                value={posture}
                onChange={(event) => setPosture(event.target.value)}
                className="bg-transparent text-xs text-foreground outline-none"
              >
                <option value="all">{`${d.filterPosture} · ${d.all}`}</option>
                {postures.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-3 py-2 text-xs text-muted">
              <Film className="h-3.5 w-3.5" />
              <span className="sr-only">{d.filterShots}</span>
              <select
                value={shots}
                onChange={(event) => setShots(event.target.value)}
                className="bg-transparent text-xs text-foreground outline-none"
              >
                <option value="all">{`${d.filterShots} · ${d.all}`}</option>
                <option value="single">{d.singleShot}</option>
                <option value="multi">{d.multiShot}</option>
              </select>
            </label>

            {hasFilters ? (
              <button
                type="button"
                onClick={reset}
                className="rounded-xl border border-border/80 px-3 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-foreground"
              >
                {d.reset}
              </button>
            ) : null}
          </div>
        </div>

        <p className="text-xs text-muted">
          {interpolate(d.showing, { count: filtered.length })}
        </p>

        {filtered.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((item) => (
              <DanceCard key={item.id} item={item} onOpen={() => open(item)} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border/80 bg-surface/30 py-16 text-center">
            <Search className="mx-auto h-8 w-8 text-muted/50" />
            <h3 className="mt-4 text-sm font-medium">{d.noMatch}</h3>
            <p className="mt-1 text-xs text-muted">{d.noMatchHint}</p>
            <button
              type="button"
              onClick={reset}
              className="mt-4 rounded-xl border border-border/80 px-4 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-foreground"
            >
              {d.reset}
            </button>
          </div>
        )}
      </section>

      {selected ? (
        <DanceDrawer
          item={selected}
          variant={variant}
          onVariant={setVariant}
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

function DanceCard({
  item,
  onOpen,
}: {
  item: DanceItem;
  onOpen: () => void;
}) {
  const { dict } = useI18n();
  const d = dict.dance;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hovering, setHovering] = useState(false);
  const video = mediaUrl(item.video_url);
  const poster = mediaUrl(item.poster_url);

  function startPreview() {
    setHovering(true);
    const element = videoRef.current;
    if (!element) return;
    element.currentTime = 0;
    void element.play().catch(() => undefined);
  }

  function stopPreview() {
    setHovering(false);
    const element = videoRef.current;
    if (!element) return;
    element.pause();
    element.currentTime = 0;
  }

  return (
    <article className="group">
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={startPreview}
        onMouseLeave={stopPreview}
        onFocus={startPreview}
        onBlur={stopPreview}
        className="block w-full text-left"
        aria-label={`${d.viewPrompt}: ${item.title}`}
      >
        <div className="relative aspect-[9/16] overflow-hidden rounded-2xl border border-border/80 bg-black/60 transition duration-300 group-hover:border-accent/50 group-hover:shadow-xl group-hover:shadow-accent/10">
          {video ? (
            <video
              ref={videoRef}
              src={video}
              poster={poster ?? undefined}
              muted
              loop
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          ) : poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={poster}
              alt={item.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full w-full place-items-center">
              <Film className="h-8 w-8 text-muted/40" />
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/65 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

          <span className="absolute left-2.5 top-2.5 rounded-md border border-white/10 bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
            {item.model ?? "MiniMax H3"}
          </span>

          {item.duration ? (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10px] text-white backdrop-blur">
              <Clock className="h-3 w-3" />
              {item.duration.toFixed(1)}s
            </span>
          ) : null}

          <span className="absolute right-2.5 bottom-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition group-hover:bg-accent">
            <Play className="h-3.5 w-3.5 fill-current" />
          </span>

          {hovering ? (
            <span className="absolute left-2.5 bottom-3 inline-flex items-center gap-1 rounded-md bg-accent/90 px-2 py-1 text-[10px] font-medium text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              {d.playing}
            </span>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 p-3">
            <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-white">
              {item.title}
            </h3>
            <p className="mt-1 line-clamp-1 text-[10px] text-white/70">
              {item.subtitle}
            </p>
          </div>
        </div>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 px-0.5 text-[10px] text-muted">
        <span className="rounded-md bg-surface-2/80 px-1.5 py-0.5">
          {item.structure}
        </span>
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3 w-3" />
          {item.action_units}
        </span>
        <span className="inline-flex items-center gap-1">
          <Music2 className="h-3 w-3" />
          {item.has_vocal ? d.hasVocal : d.noVocal}
        </span>
      </div>
      <p className="mt-1 px-0.5 text-[10px] text-muted/70">{d.hoverHint}</p>
    </article>
  );
}

function DanceDrawer({
  item,
  variant,
  onVariant,
  onClose,
}: {
  item: DanceItem;
  variant: Variant;
  onVariant: (value: Variant) => void;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const d = dict.dance;
  const video = mediaUrl(item.video_url);
  const poster = mediaUrl(item.poster_url);
  const text = variant === "i2va" ? item.i2va_prompt : item.t2va_prompt;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <button
        type="button"
        aria-label={d.closePanel}
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />

      <div className="scrollbar-thin relative h-full w-full max-w-2xl overflow-y-auto border-l border-border/80 bg-surface shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border/70 bg-surface/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-widest text-accent">
              {d.badge}
            </p>
            <h2 className="truncate text-base font-semibold">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={d.closePanel}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/80 text-muted transition hover:border-accent/40 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          <div className="mx-auto max-w-[300px] overflow-hidden rounded-2xl border border-border/70 bg-black">
            {video ? (
              <video
                key={item.id}
                src={video}
                poster={poster ?? undefined}
                controls
                autoPlay
                muted
                loop
                playsInline
                className="aspect-[9/16] w-full bg-black object-contain"
              />
            ) : poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster}
                alt={item.title}
                className="aspect-[9/16] w-full object-cover"
              />
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MetaBox label={d.structure} value={item.structure} />
            <MetaBox label={d.posture} value={item.posture} />
            <MetaBox
              label={d.h3Duration}
              value={`${item.h3_duration ?? "—"} ${d.seconds}`}
            />
            <MetaBox label={d.actionUnits} value={String(item.action_units)} />
          </div>

          {item.description ? (
            <p className="text-sm leading-7 text-muted">{item.description}</p>
          ) : null}

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-xl border border-border/70 bg-background/60 p-1">
                <button
                  type="button"
                  onClick={() => onVariant("i2va")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    variant === "i2va"
                      ? "bg-accent/20 text-accent"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {d.tabI2VA}
                </button>
                <button
                  type="button"
                  onClick={() => onVariant("t2va")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    variant === "t2va"
                      ? "bg-accent/20 text-accent"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {d.tabT2VA}
                </button>
              </div>
              <CopyButton
                text={text}
                label={variant === "i2va" ? d.copyI2VA : d.copyT2VA}
              />
            </div>
            <p className="mb-2 flex items-start gap-1.5 text-xs text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {variant === "i2va" ? d.i2vaHint : d.t2vaHint}
            </p>
            <pre className="scrollbar-thin max-h-72 overflow-auto rounded-xl border border-border/70 bg-background/60 p-4 font-mono text-[12px] leading-6 whitespace-pre-wrap break-words text-foreground/90">
              {text || d.emptyPrompt}
            </pre>
          </section>

          {item.timeline.length > 0 ? (
            <section>
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-medium">
                <Film className="h-4 w-4 text-accent" />
                {d.timeline}
              </h3>
              <ol className="space-y-1.5">
                {item.timeline.map((entry, index) => (
                  <li
                    key={`${entry.t}-${index}`}
                    className="flex gap-3 rounded-lg border border-border/50 bg-background/40 px-3 py-2"
                  >
                    <span className="w-28 shrink-0 font-mono text-[11px] leading-5 text-accent">
                      {entry.t}
                    </span>
                    <span className="text-xs leading-5 text-muted">
                      {entry.a}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {item.notes ? (
            <div className="rounded-xl border border-accent/25 bg-accent/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-accent">
                <Info className="h-3.5 w-3.5" />
                {d.usageNotes}
              </p>
              <p className="mt-1.5 text-xs leading-6 text-muted">{item.notes}</p>
            </div>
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
            {d.openDetail}
            <ArrowUpRight className="h-4 w-4" />
          </LocalizedLink>
          <p className="text-center text-[11px] text-muted">
            {d.relatedHint}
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
