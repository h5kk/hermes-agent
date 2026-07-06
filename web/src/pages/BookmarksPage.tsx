import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import {
  ArrowUpDown,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Filter,
  Globe2,
  Inbox,
  Link as LinkIcon,
  RefreshCw,
  Search,
  Send,
  Tags,
  X,
} from "lucide-react";
import { Badge } from "@nous-research/ui/ui/components/badge";
import { Button } from "@nous-research/ui/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@nous-research/ui/ui/components/card";
import { Input } from "@nous-research/ui/ui/components/input";
import { Label } from "@nous-research/ui/ui/components/label";
import { Segmented } from "@nous-research/ui/ui/components/segmented";
import { Select, SelectOption } from "@nous-research/ui/ui/components/select";
import { Spinner } from "@nous-research/ui/ui/components/spinner";
import { usePageHeader } from "@/contexts/usePageHeader";
import { api } from "@/lib/api";
import type { BookmarkItem, BookmarksResponse } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PluginSlot } from "@/plugins";

const ADDRESS_STORAGE_KEY = "hermes-bookmarks-bluebubbles-address";
const DAYS_STORAGE_KEY = "hermes-bookmarks-days";
const SORT_STORAGE_KEY = "hermes-bookmarks-sort";
const VIEW_STORAGE_KEY = "hermes-bookmarks-view";
const DIRECTION_STORAGE_KEY = "hermes-bookmarks-direction";
const GROUP_STORAGE_KEY = "hermes-bookmarks-group";

const SURFACE = "border-midground/15 bg-background-base/70 backdrop-blur-2xl";
const PANEL = "border-midground/15 bg-background/35";
const PANEL_MUTED = "border-midground/10 bg-midground/5";
const TEXT_MUTED = "text-midground/60";
const TEXT_SOFT = "text-midground/75";

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

type SortMode = "newest" | "oldest" | "domain" | "title";
type ViewMode = "review" | "table";
type DirectionMode = "all" | "sent" | "received";
type GroupMode = "date" | "domain" | "tag";
type BookmarkBucket = {
  id: string;
  label: string;
  items: BookmarkItem[];
};

function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

function formatRelativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.max(1, Math.round(diffMs / 60000));
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;

  const days = Math.round(hours / 24);
  if (days < 45) return `${days}d ago`;

  const months = Math.round(days / 30);
  return `${months}mo ago`;
}

function compactCount(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: "compact" }).format(value);
}

function hostnameLabel(domain: string): string {
  return domain.replace(/^www\./, "") || "link";
}

function bucketForItem(item: BookmarkItem): string {
  const date = new Date(item.date);
  if (Number.isNaN(date.getTime())) return "older";

  const ageDays = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (ageDays <= 0) return "today";
  if (ageDays <= 1) return "yesterday";
  if (ageDays <= 7) return "week";
  if (ageDays <= 30) return "month";
  return "older";
}

function bucketLabel(id: string): string {
  if (id === "today") return "Today";
  if (id === "yesterday") return "Yesterday";
  if (id === "week") return "This week";
  if (id === "month") return "This month";
  return "Older";
}

function buildDateBuckets(items: BookmarkItem[]): BookmarkBucket[] {
  const order = ["today", "yesterday", "week", "month", "older"];
  const groups = new Map<string, BookmarkItem[]>();
  for (const item of items) {
    const bucket = bucketForItem(item);
    groups.set(bucket, [...(groups.get(bucket) ?? []), item]);
  }
  return order
    .map((id) => ({ id, label: bucketLabel(id), items: groups.get(id) ?? [] }))
    .filter((bucket) => bucket.items.length > 0);
}

function buildDomainBuckets(items: BookmarkItem[]): BookmarkBucket[] {
  const groups = new Map<string, BookmarkItem[]>();
  for (const item of items) {
    const domain = hostnameLabel(item.domain);
    groups.set(domain, [...(groups.get(domain) ?? []), item]);
  }
  return Array.from(groups.entries())
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([id, bucketItems]) => ({ id, label: id, items: bucketItems }));
}

function buildTagBuckets(items: BookmarkItem[]): BookmarkBucket[] {
  const groups = new Map<string, BookmarkItem[]>();
  for (const item of items) {
    const primaryTag = item.tags[0] ? `#${item.tags[0]}` : "untagged";
    groups.set(primaryTag, [...(groups.get(primaryTag) ?? []), item]);
  }
  return Array.from(groups.entries())
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([id, bucketItems]) => ({ id, label: id, items: bucketItems }));
}

function buildBuckets(items: BookmarkItem[], group: GroupMode): BookmarkBucket[] {
  if (group === "domain") return buildDomainBuckets(items);
  if (group === "tag") return buildTagBuckets(items);
  return buildDateBuckets(items);
}

function FilterChip({
  active,
  children,
  count,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-w-0 items-center justify-between gap-2 border px-2.5 py-1.5 text-left text-xs transition",
        active ? "border-midground/40 bg-midground/15 text-midground" : "border-midground/15 bg-background/30 text-midground/65 hover:border-midground/30 hover:text-midground",
      )}
    >
      <span className="truncate">{children}</span>
      {count !== undefined && (
        <span className={cn("shrink-0 px-1.5 py-0.5 text-[10px]", active ? "bg-midground text-background-base" : "bg-midground/10 text-midground/60")}>
          {compactCount(count)}
        </span>
      )}
    </button>
  );
}

function Metric({ icon: Icon, label, value, hint }: { icon: ComponentType<{ className?: string }>; label: string; value: string; hint: string }) {
  return (
    <Card className={`${PANEL_MUTED} min-w-0`}>
      <CardContent className="flex items-center gap-3 p-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center border border-midground/15 bg-background/40 text-midground">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className={`text-[11px] font-medium uppercase tracking-[0.12em] ${TEXT_MUTED}`}>{label}</div>
          <div className="truncate text-lg font-semibold text-midground">{value}</div>
          <div className={`truncate text-xs ${TEXT_MUTED}`}>{hint}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function DirectionBadge({ sentByMe }: { sentByMe: boolean }) {
  return (
    <Badge tone={sentByMe ? "success" : "outline"} className="gap-1 text-[10px]">
      {sentByMe ? <Send className="h-3 w-3" /> : <Inbox className="h-3 w-3" />}
      {sentByMe ? "sent" : "received"}
    </Badge>
  );
}

function BookmarkTags({ tags, max = 5 }: { tags: string[]; max?: number }) {
  const visible = tags.slice(0, max);
  const hidden = tags.length - visible.length;

  if (!tags.length) return <span className={`text-xs ${TEXT_MUTED}`}>untagged</span>;

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((tag) => (
        <Badge key={tag} tone="secondary" className="text-[10px]">
          #{tag}
        </Badge>
      ))}
      {hidden > 0 && (
        <Badge tone="outline" className="text-[10px]">
          +{hidden}
        </Badge>
      )}
    </div>
  );
}

function BookmarkTitle({ item }: { item: BookmarkItem }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className="group inline-flex max-w-full items-center gap-2 text-sm font-semibold text-midground hover:text-midground/80"
    >
      <span className="truncate">{item.title || item.url}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-55 transition group-hover:opacity-100" />
    </a>
  );
}

function BookmarkReviewRow({ item }: { item: BookmarkItem }) {
  return (
    <article className="grid gap-3 border-t border-midground/10 px-3 py-3 first:border-t-0 md:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-midground/60">
          <span className="inline-flex min-w-0 items-center gap-1">
            <Globe2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{hostnameLabel(item.domain)}</span>
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5" />
            {formatRelativeTime(item.date)}
          </span>
          <DirectionBadge sentByMe={item.sent_by_me} />
        </div>
        <BookmarkTitle item={item} />
        <p className={`mt-1.5 line-clamp-2 text-sm leading-6 ${TEXT_SOFT}`}>{item.summary}</p>
        {item.note && <p className={`mt-1 line-clamp-2 text-xs leading-5 ${TEXT_MUTED}`}>{item.note}</p>}
      </div>
      <div className="flex min-w-0 flex-col justify-between gap-2 md:items-end">
        <BookmarkTags tags={item.tags} />
        <div className={`max-w-full truncate text-xs ${TEXT_MUTED}`} title={formatDate(item.date)}>
          {formatDate(item.date)}
        </div>
      </div>
    </article>
  );
}

function BookmarkTable({ items }: { items: BookmarkItem[] }) {
  return (
    <Card className={`${PANEL} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-left text-sm">
          <thead className="border-b border-midground/15 bg-midground/5 text-[11px] uppercase tracking-[0.12em] text-midground/60">
            <tr>
              <th className="w-[40%] px-3 py-2 font-medium">Link and summary</th>
              <th className="w-[18%] px-3 py-2 font-medium">Source</th>
              <th className="w-[22%] px-3 py-2 font-medium">Tags</th>
              <th className="w-[12%] px-3 py-2 font-medium">Date</th>
              <th className="w-[8%] px-3 py-2 font-medium">Dir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-midground/10">
            {items.map((item) => (
              <tr key={item.id} className="align-top transition hover:bg-midground/5">
                <td className="px-3 py-3">
                  <BookmarkTitle item={item} />
                  <p className={`mt-1 line-clamp-2 text-xs leading-5 ${TEXT_SOFT}`}>{item.summary}</p>
                  {item.note && <p className={`mt-1 truncate text-xs ${TEXT_MUTED}`}>{item.note}</p>}
                </td>
                <td className={`px-3 py-3 ${TEXT_SOFT}`}>
                  <div className="flex min-w-0 items-center gap-2">
                    <Globe2 className="h-3.5 w-3.5 shrink-0 text-midground/55" />
                    <span className="truncate">{hostnameLabel(item.domain)}</span>
                  </div>
                </td>
                <td className="px-3 py-3"><BookmarkTags tags={item.tags} max={3} /></td>
                <td className={`px-3 py-3 text-xs ${TEXT_MUTED}`} title={formatDate(item.date)}>{formatRelativeTime(item.date)}</td>
                <td className="px-3 py-3"><DirectionBadge sentByMe={item.sent_by_me} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function EmptyState({ filtersActive, onClear }: { filtersActive: boolean; onClear: () => void }) {
  return (
    <Card className={`${PANEL} p-8 text-center`}>
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center border border-midground/15 bg-midground/5 text-midground/60">
        <Search className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-midground">{filtersActive ? "No matching links" : "No bookmarks loaded"}</h3>
      <p className={`mx-auto mt-1 max-w-md text-sm leading-6 ${TEXT_MUTED}`}>
        {filtersActive ? "Clear filters or widen the date range to continue reviewing." : "Load the BlueBubbles self-chat source to build the review inbox."}
      </p>
      {filtersActive && (
        <Button outlined size="sm" className="mt-4" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </Card>
  );
}

export default function BookmarksPage() {
  const { setAfterTitle, setEnd } = usePageHeader();
  const [address, setAddress] = useState(() => readStored(ADDRESS_STORAGE_KEY, ""));
  const [days, setDays] = useState(() => Number(readStored(DAYS_STORAGE_KEY, "90")) || 90);
  const [sort, setSort] = useState<SortMode>(() => readStored(SORT_STORAGE_KEY, "newest") as SortMode);
  const [view, setView] = useState<ViewMode>(() => readStored(VIEW_STORAGE_KEY, "review") as ViewMode);
  const [direction, setDirection] = useState<DirectionMode>(() => readStored(DIRECTION_STORAGE_KEY, "all") as DirectionMode);
  const [group, setGroup] = useState<GroupMode>(() => readStored(GROUP_STORAGE_KEY, "date") as GroupMode);
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState("all");
  const [activeDomain, setActiveDomain] = useState("all");
  const [data, setData] = useState<BookmarksResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .getBookmarks({ address, days, limit: 500, fromMeOnly: direction === "sent" })
      .then((result) => {
        setData(result);
        if (result.source.address && result.source.address !== address) {
          setAddress(result.source.address);
        }
        try {
          if (result.source.address) {
            localStorage.setItem(ADDRESS_STORAGE_KEY, result.source.address);
          }
          localStorage.setItem(DAYS_STORAGE_KEY, String(days));
        } catch {
          // best effort only
        }
      })
      .catch((err) => setError(String(err)))
      .finally(() => setLoading(false));
  }, [address, days, direction]);

  useLayoutEffect(() => {
    const tagCount = data ? Object.keys(data.tags).length : 0;
    setAfterTitle(
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="secondary" className="text-[10px] tabular-nums">
          {data ? `${data.total} links` : "BlueBubbles"}
        </Badge>
        {data && (
          <Badge tone="outline" className="text-[10px] tabular-nums">
            {tagCount} tags
          </Badge>
        )}
      </div>,
    );
    setEnd(
      <Button ghost size="icon" onClick={load} disabled={loading} aria-label="Refresh bookmarks">
        {loading ? <Spinner /> : <RefreshCw />}
      </Button>,
    );
    return () => {
      setAfterTitle(null);
      setEnd(null);
    };
  }, [data, load, loading, setAfterTitle, setEnd]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sort);
      localStorage.setItem(VIEW_STORAGE_KEY, view);
      localStorage.setItem(DIRECTION_STORAGE_KEY, direction);
      localStorage.setItem(GROUP_STORAGE_KEY, group);
    } catch {
      // best effort only
    }
  }, [direction, group, sort, view]);

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => data?.items ?? [], [data]);

  const tagOptions = useMemo(
    () => Object.entries(data?.tags ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [data],
  );

  const domainOptions = useMemo(
    () => Object.entries(data?.domains ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const next = [...items].filter((item) => {
      if (direction === "sent" && !item.sent_by_me) return false;
      if (direction === "received" && item.sent_by_me) return false;
      if (activeTag !== "all" && !item.tags.includes(activeTag)) return false;
      if (activeDomain !== "all" && item.domain !== activeDomain) return false;
      if (!q) return true;
      return [item.title, item.summary, item.url, item.domain, item.note, item.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    next.sort((a, b) => {
      if (sort === "oldest") return a.timestamp - b.timestamp;
      if (sort === "domain") return a.domain.localeCompare(b.domain) || b.timestamp - a.timestamp;
      if (sort === "title") return a.title.localeCompare(b.title) || b.timestamp - a.timestamp;
      return b.timestamp - a.timestamp;
    });
    return next;
  }, [activeDomain, activeTag, direction, items, query, sort]);

  const buckets = useMemo(() => buildBuckets(filtered, group), [filtered, group]);
  const filtersActive = Boolean(query || activeTag !== "all" || activeDomain !== "all" || direction !== "all");
  const latest = items.length ? items.reduce((max, item) => Math.max(max, item.timestamp), 0) : 0;
  const sourceServer = data?.source.server || "BlueBubbles";

  const clearFilters = () => {
    setQuery("");
    setActiveTag("all");
    setActiveDomain("all");
    setDirection("all");
  };

  return (
    <div className="flex flex-col gap-4 pb-8 text-midground">
      <PluginSlot name="bookmarks:top" />

      <Card className={`${SURFACE} overflow-hidden`}>
        <CardContent className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className={`mb-1 flex items-center gap-2 text-xs uppercase tracking-[0.16em] ${TEXT_MUTED}`}>
                  <Bookmark className="h-3.5 w-3.5" />
                  Review inbox
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-midground">Bookmarks</h2>
                <p className={`mt-1 max-w-3xl text-sm leading-6 ${TEXT_SOFT}`}>
                  Fast triage for links, repos, articles, and notes sent to yourself. Scan summaries, jump by tag or domain, then open what is worth researching.
                </p>
              </div>
              <Segmented<ViewMode>
                value={view}
                onChange={setView}
                options={[
                  { label: "Review", value: "review" },
                  { label: "Table", value: "table" },
                ]}
              />
            </div>

            <div className="grid gap-2 lg:grid-cols-[minmax(16rem,1fr)_7rem_auto_auto]">
              <Input
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Self-chat address"
                aria-label="BlueBubbles bookmark source address"
                className="border-midground/15 bg-background/40 text-midground placeholder:text-midground/45"
              />
              <Input
                value={String(days)}
                onChange={(event) => setDays(Math.max(1, Number(event.target.value) || 90))}
                type="number"
                min={1}
                max={366}
                aria-label="Days to include"
                className="border-midground/15 bg-background/40 text-midground"
              />
              <Segmented<DirectionMode>
                value={direction}
                onChange={setDirection}
                options={[
                  { label: "All", value: "all" },
                  { label: "Sent", value: "sent" },
                  { label: "Received", value: "received" },
                ]}
              />
              <Button onClick={load} disabled={loading} prefix={loading ? <Spinner /> : <RefreshCw />}>
                Load
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Metric icon={LinkIcon} label="Links" value={data ? compactCount(data.total) : "-"} hint={data ? `${filtered.length} visible` : "not loaded"} />
            <Metric icon={Tags} label="Tags" value={data ? compactCount(tagOptions.length) : "-"} hint={tagOptions[0] ? `top #${tagOptions[0][0]}` : "no tags yet"} />
            <Metric icon={Globe2} label="Domains" value={data ? compactCount(domainOptions.length) : "-"} hint={domainOptions[0] ? hostnameLabel(domainOptions[0][0]) : sourceServer} />
            <Metric icon={Clock3} label="Fresh" value={latest ? formatRelativeTime(new Date(latest * 1000).toISOString()) : "-"} hint={data ? `${data.scanned_messages} scanned` : "awaiting scan"} />
          </div>
        </CardContent>
      </Card>

      <Card className={`${PANEL} p-3`}>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-midground/50" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, URL, domain, summary, note, or tag"
              aria-label="Search bookmarks"
              className="pl-9 text-midground placeholder:text-midground/45"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<GroupMode>
              value={group}
              onChange={setGroup}
              options={[
                { label: "Date", value: "date" },
                { label: "Domain", value: "domain" },
                { label: "Tag", value: "tag" },
              ]}
            />
            <Label className={`inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] ${TEXT_MUTED}`}>
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sort
            </Label>
            <Select value={sort} onValueChange={(value) => setSort(value as SortMode)} className="w-40">
              <SelectOption value="newest">Newest first</SelectOption>
              <SelectOption value="oldest">Oldest first</SelectOption>
              <SelectOption value="domain">Domain</SelectOption>
              <SelectOption value="title">Title</SelectOption>
            </Select>
            {filtersActive && (
              <Button outlined size="sm" onClick={clearFilters} prefix={<X />}>
                Clear
              </Button>
            )}
          </div>
        </div>
      </Card>

      {error && (
        <Card className="border-destructive/35 bg-destructive/10 p-4 text-sm leading-6 text-destructive">
          {error.includes("address query parameter") ? (
            <>
              Enter the BlueBubbles self-chat phone number or email above. If <span className="font-mono">BLUEBUBBLES_ALLOWED_USERS</span> is configured, Hermes can use the first address automatically.
            </>
          ) : (
            error
          )}
        </Card>
      )}

      <section className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="space-y-3">
          <Card className={PANEL}>
            <CardHeader className="p-3">
              <CardTitle className="flex items-center gap-2 text-xs">
                <Filter className="h-3.5 w-3.5" />
                Quick filters
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-3">
              <div>
                <div className={`mb-2 text-[11px] uppercase tracking-[0.12em] ${TEXT_MUTED}`}>Direction</div>
                <div className="grid grid-cols-3 gap-1">
                  {(["all", "sent", "received"] as const).map((value) => (
                    <FilterChip key={value} active={direction === value} onClick={() => setDirection(value)}>
                      {value === "all" ? "All" : value === "sent" ? "Sent" : "Recv"}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div>
                <div className={`mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] ${TEXT_MUTED}`}>
                  <Tags className="h-3.5 w-3.5" />
                  Tags
                </div>
                <div className="flex max-h-72 flex-col gap-2 overflow-auto">
              <FilterChip active={activeTag === "all"} count={items.length} onClick={() => setActiveTag("all")}>
                All tags
              </FilterChip>
              {tagOptions.slice(0, 28).map(([tag, count]) => (
                <FilterChip key={tag} active={activeTag === tag} count={count} onClick={() => setActiveTag(tag)}>
                  #{tag}
                </FilterChip>
              ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className={PANEL}>
            <CardHeader className="p-3">
              <CardTitle className="flex items-center gap-2 text-xs">
                <Globe2 className="h-3.5 w-3.5" />
                Domains
              </CardTitle>
            </CardHeader>
            <CardContent className="flex max-h-72 flex-col gap-2 overflow-auto p-3">
              <FilterChip active={activeDomain === "all"} count={items.length} onClick={() => setActiveDomain("all")}>
                All domains
              </FilterChip>
              {domainOptions.slice(0, 22).map(([domain, count]) => (
                <FilterChip key={domain} active={activeDomain === domain} count={count} onClick={() => setActiveDomain(domain)}>
                  {hostnameLabel(domain)}
                </FilterChip>
              ))}
            </CardContent>
          </Card>
        </aside>

        <main className="min-w-0 space-y-3">
          {data && (
            <Card className={`${PANEL} px-3 py-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={TEXT_SOFT}>
                  Showing <span className="font-semibold text-midground">{filtered.length}</span> of <span className="font-semibold text-midground">{data.total}</span> links from {data.days} days.
                </span>
                <span className={`inline-flex items-center gap-2 ${TEXT_MUTED}`}>
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  {data.scanned_messages} messages via {sourceServer}
                  {data.profile_ms !== undefined && (
                    <Badge tone={data.cached ? "secondary" : "outline"} className="text-[10px]">
                      {data.cached ? "cached" : `${Math.round(data.profile_ms)}ms`}
                    </Badge>
                  )}
                </span>
              </div>
            </Card>
          )}

          {loading && !data ? (
            <Card className={`${PANEL} grid min-h-72 place-items-center text-midground`}>
              <Spinner className="text-2xl" />
            </Card>
          ) : data && filtered.length ? (
            view === "table" ? (
              <BookmarkTable items={filtered} />
            ) : (
              <div className="space-y-3">
                {buckets.map((bucket) => (
                  <Card key={bucket.id} className={`${PANEL} overflow-hidden`}>
                    <CardHeader className="flex-row items-center justify-between p-3">
                      <CardTitle className="flex items-center gap-2 text-xs">
                        <Filter className="h-3.5 w-3.5" />
                        {bucket.label}
                      </CardTitle>
                      <Badge tone="outline" className="text-[10px]">
                        {bucket.items.length}
                      </Badge>
                    </CardHeader>
                    <CardContent className="p-0">
                      {bucket.items.map((item) => (
                        <BookmarkReviewRow key={item.id} item={item} />
                      ))}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : (
            <EmptyState filtersActive={filtersActive} onClear={clearFilters} />
          )}
        </main>
      </section>
    </div>
  );
}
