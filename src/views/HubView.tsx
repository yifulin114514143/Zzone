import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Copy,
  Cpu,
  Database,
  Download,
  Heart,
  RefreshCw,
  Rss,
  Smartphone,
  Upload,
} from "lucide-react";
import { localizeSource } from "../industry/localizedData";
import { buildUnifiedNewsList, type RawOfficialArticle } from "../industry/news";
import {
  COLLECTOR_SOURCES,
  type CollectorSourceGroup,
  type CollectorSourceInfo,
  type CollectorSourceRegion,
} from "../industry/site";
import type { MerchItem, NewsItem } from "../industry/types";
import { useI18n, type AppLang } from "../lib/i18n";
import { createUserDataBackup, parseUserDataBackup } from "../lib/storage";
import { relativeHoursText } from "../lib/time";
import { NewsCard } from "../components/NewsCard";
import { SourceBadge } from "../components/SourceIcon";

interface HubViewProps {
  news: NewsItem[];
  merch: MerchItem[];
  bookmarks: Set<string>;
  wishlist: Set<string>;
  readIds: Set<string>;
  syncedAt: string;
  isSyncing: boolean;
  onSync: () => void;
  onApplyNews: (items: NewsItem[]) => void;
  onOpenItem: (item: NewsItem) => void;
  onOpenMerch: (item: MerchItem) => void;
  onToggleBookmark: (id: string) => void;
  onToggleWish: (id: string) => void;
  onImportBackup: (data: { bookmarks: string[]; wishlist: string[]; read: string[] }) => void;
  onNotify: (msg: string) => void;
}

interface StatusResp {
  ok: boolean;
  syncRuns: number;
  fetchedAt?: string;
  sourceStats?: Record<string, number>;
  liveEventsCount?: number;
  liveMerchCount?: number;
  mihoyogiftTotal?: number;
  pool?: {
    totalAccounts: number;
    activeAccounts: number;
  };
  llm?: {
    enabled: boolean;
    healthy: boolean;
    model: string | null;
    cachedSummaries: number;
    callsToday: number;
    dailyLimit: number;
    cacheHits: number;
    lastError: string | null;
  };
}

const GROUP_COPY: Record<
  AppLang,
  {
    all: string;
    official: string;
    events_fan: string;
    merch_goods: string;
    regions: Record<CollectorSourceRegion, string>;
    liveMatrixDesc: string;
    lastSyncPrefix: string;
    unitItems: (n: number) => string;
    unitEvents: (n: number) => string;
    unitMerch: (n: number) => string;
    savedTabNews: (n: number) => string;
    savedTabWish: (n: number) => string;
    noWishlist: string;
    exportBtn: string;
    importBtn: string;
    exportOk: string;
    importOk: (b: number, w: number) => string;
    importErr: string;
    removeWish: string;
  }
> = {
  zh: {
    all: "全部信源",
    official: "国内外官方",
    events_fan: "漫展与同人",
    merch_goods: "国内外周边与谷子",
    regions: { cn: "国服/国内", global: "全球", jp: "日本", kr: "韩国", tw: "港澳台" },
    liveMatrixDesc: "免号池直连中/英/日/韩/繁中全官方、米游社、HoYoLAB、YouTube RSS、B站会员购漫展、CPP 同人展与米游铺全量商品。",
    lastSyncPrefix: "上次同步：",
    unitItems: (n) => `${n} 条实况`,
    unitEvents: (n) => `${n} 场实况`,
    unitMerch: (n) => `${n} 款在库`,
    savedTabNews: (n) => `收藏资讯 (${n})`,
    savedTabWish: (n) => `周边心愿单 (${n})`,
    noWishlist: "还没有加入心愿单的周边。在「周边」页点击爱心即可加入，方便跟踪补货与截单。",
    exportBtn: "导出备份",
    importBtn: "导入恢复",
    exportOk: "已导出本地收藏与心愿单备份 (.json)",
    importOk: (b, w) => `已合并恢复 ${b} 条收藏资讯与 ${w} 款心愿周边`,
    importErr: "备份文件格式无效，请选择 Zzone 导出的 JSON 文件",
    removeWish: "移出心愿单",
  },
  ja: {
    all: "全ソース",
    official: "国内外公式",
    events_fan: "展示会・同人",
    merch_goods: "国内外グッズ",
    regions: { cn: "中国", global: "グローバル", jp: "日本", kr: "韓国", tw: "台湾・香港" },
    liveMatrixDesc: "中/英/日/韓/繁中公式・米遊社・HoYoLAB・YouTube RSS・展示会/同人即売会・公式ショップ全商品に直接接続。",
    lastSyncPrefix: "最終同期：",
    unitItems: (n) => `${n} 件取得`,
    unitEvents: (n) => `${n} 件取得`,
    unitMerch: (n) => `${n} 点取得`,
    savedTabNews: (n) => `保存ニュース (${n})`,
    savedTabWish: (n) => `欲しいグッズ (${n})`,
    noWishlist: "ウィッシュリストにグッズがありません。「グッズ」ページでハートを押すと登録できます。",
    exportBtn: "バックアップ出力",
    importBtn: "復元インポート",
    exportOk: "保存データとウィッシュリストを JSON 出力しました",
    importOk: (b, w) => `ニュース ${b} 件・グッズ ${w} 点を統合復元しました`,
    importErr: "無効なファイル形式です。Zzone の JSON を選択してください",
    removeWish: "リストから削除",
  },
  ko: {
    all: "전체 소스",
    official: "국내외 공식",
    events_fan: "행사 · 동인전",
    merch_goods: "국내외 굿즈",
    regions: { cn: "중국", global: "글로벌", jp: "일본", kr: "한국", tw: "대만·홍콩" },
    liveMatrixDesc: "중/영/일/한/번체 공식·미유사·HoYoLAB·YouTube RSS·행사 티켓·CPP 동인전 및 공식 굿즈 전체를 직접 수집합니다.",
    lastSyncPrefix: "최근 동기화: ",
    unitItems: (n) => `${n}건 수신`,
    unitEvents: (n) => `${n}건 수신`,
    unitMerch: (n) => `${n}종 동기화`,
    savedTabNews: (n) => `북마크 소식 (${n})`,
    savedTabWish: (n) => `굿즈 위시리스트 (${n})`,
    noWishlist: "위시리스트에 담긴 굿즈가 없습니다. 굿즈 페이지에서 하트를 눌러 추가해 보세요.",
    exportBtn: "백업 내보내기",
    importBtn: "백업 불러오기",
    exportOk: "북마크 및 위시리스트 백업(.json)을 내보냈습니다",
    importOk: (b, w) => `북마크 ${b}건과 위시리스트 ${w}종을 복원했습니다`,
    importErr: "올바르지 않은 백업 파일입니다. Zzone JSON 파일을 선택해 주세요",
    removeWish: "위시리스트에서 제거",
  },
  en: {
    all: "All Sources",
    official: "Global Official",
    events_fan: "Expos & Fan Only",
    merch_goods: "Merch & Figures",
    regions: { cn: "China", global: "Global", jp: "Japan", kr: "Korea", tw: "TW/HK" },
    liveMatrixDesc: "Direct zero-pool feeds across CN/EN/JP/KR/TW official sites, Miyoushe, HoYoLAB, YouTube RSS, ticketing expos, CPP fan events & full miHoYoGift catalog.",
    lastSyncPrefix: "Last sync: ",
    unitItems: (n) => `${n} live`,
    unitEvents: (n) => `${n} live`,
    unitMerch: (n) => `${n} synced`,
    savedTabNews: (n) => `Saved News (${n})`,
    savedTabWish: (n) => `Merch Wishlist (${n})`,
    noWishlist: "No merch items wishlisted yet. Tap the heart on any item in Merch to track drops and restocks.",
    exportBtn: "Export Backup",
    importBtn: "Import Backup",
    exportOk: "Exported bookmarks & wishlist backup (.json)",
    importOk: (b, w) => `Merged ${b} saved news & ${w} wishlist items`,
    importErr: "Invalid backup file. Please choose a Zzone JSON export",
    removeWish: "Remove from wishlist",
  },
};

export const HubView: React.FC<HubViewProps> = ({
  news,
  merch,
  bookmarks,
  wishlist,
  readIds,
  syncedAt,
  isSyncing,
  onSync,
  onApplyNews,
  onOpenItem,
  onOpenMerch,
  onToggleBookmark,
  onToggleWish,
  onImportBackup,
  onNotify,
}) => {
  const { lang, t } = useI18n();
  const groupCopy = GROUP_COPY[lang];
  const [status, setStatus] = useState<StatusResp | null>(null);
  const [isEnriching, setIsEnriching] = useState(false);
  const [groupFilter, setGroupFilter] = useState<"all" | CollectorSourceGroup>("all");
  const [savedTab, setSavedTab] = useState<"news" | "wish">("news");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatus = () => {
    fetch("/api/v1/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok) setStatus(d);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadStatus();
  }, [syncedAt]);

  const handleBatchEnrich = async () => {
    setIsEnriching(true);
    try {
      const res = await fetch("/api/ai/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 12 }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Batch enrich failed");
      }
      if (Array.isArray(json.officialItems) && json.officialItems.length > 0 && lang === "zh") {
        onApplyNews(buildUnifiedNewsList(json.officialItems as RawOfficialArticle[]));
      }
      loadStatus();
      onNotify(`AI +${json.enrichedCount} (cache hit: ${json.cacheHitCount})`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "LLM pool unavailable");
    } finally {
      setIsEnriching(false);
    }
  };

  const savedNews = useMemo(() => news.filter((n) => bookmarks.has(n.id)), [news, bookmarks]);
  const wishedMerch = useMemo(() => merch.filter((m) => wishlist.has(m.id)), [merch, wishlist]);

  const localizedSources = useMemo(
    () => COLLECTOR_SOURCES.map((s) => localizeSource(s, lang)),
    [lang]
  );
  const liveCount = useMemo(
    () => COLLECTOR_SOURCES.filter((s) => s.mode === "live").length,
    []
  );
  const filteredSources = useMemo(
    () =>
      groupFilter === "all"
        ? localizedSources
        : localizedSources.filter((s) => s.group === groupFilter),
    [localizedSources, groupFilter]
  );

  // Map real backend live counts onto corresponding collector rows
  const getSourceLiveBadge = (s: CollectorSourceInfo): string | null => {
    if (!status) return null;
    const stats = status.sourceStats || {};
    if (s.group === "official" && typeof stats[s.platform] === "number" && stats[s.platform] > 0) {
      return groupCopy.unitItems(stats[s.platform]);
    }
    if (s.group === "events_fan" && s.mode === "live" && (status.liveEventsCount ?? 0) > 0) {
      return groupCopy.unitEvents(status.liveEventsCount || 0);
    }
    if (s.group === "merch_goods" && s.mode === "live" && (status.liveMerchCount ?? 0) > 0) {
      return groupCopy.unitMerch(status.liveMerchCount || 0);
    }
    return null;
  };

  const copyText = async (txt: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      onNotify(msg);
    } catch {
      onNotify("Copy failed");
    }
  };

  const handleExportBackup = () => {
    const payload = createUserDataBackup(bookmarks, wishlist, readIds);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `zzone-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(groupCopy.exportOk);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseUserDataBackup(text);
      if (!parsed) {
        onNotify(groupCopy.importErr);
        return;
      }
      onImportBackup(parsed);
      onNotify(groupCopy.importOk(parsed.bookmarks.length, parsed.wishlist.length));
    } catch {
      onNotify(groupCopy.importErr);
    }
  };

  const poolSnippet = `# 1. Configure server-only LLM / platform pool (ignored by git)
cp server/pool.example.json server/pool.json

# 2. Lightweight systemd service (~50MB RAM, ideal for Hangzhou ECS)
pnpm run build
sudo cp deploy/zzone.service.example /etc/systemd/system/zzone.service
sudo systemctl enable --now zzone

# 3. Auto HTTPS with Caddy
cp Caddyfile.example Caddyfile && caddy start`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      <section>
        <div className="section-head">
          <div className="section-title-group">
            <h1 className="section-title">{t.hubTitle}</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {(status?.fetchedAt || syncedAt) && (
              <span className="mono" style={{ fontSize: 12, color: "var(--text-3)" }}>
                {groupCopy.lastSyncPrefix}
                {relativeHoursText(status?.fetchedAt || syncedAt)}
              </span>
            )}
            <button type="button" className="btn-primary" onClick={onSync} disabled={isSyncing}>
              <RefreshCw size={14} className={isSyncing ? "spin" : ""} />
              {isSyncing ? t.refreshingBtn : t.refresh5SourcesBtn}
            </button>
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: 16 }}>
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-3)" }}>
              <Database size={15} color="var(--sky)" /> {t.liveSourcesCardTitle}
            </div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: "var(--sky)", margin: "6px 0" }}>
              {liveCount} LIVE · {COLLECTOR_SOURCES.length} SOURCES
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>{groupCopy.liveMatrixDesc}</div>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-3)" }}>
                <Cpu size={15} color="var(--gold-text)" /> {t.llmCardTitle}
              </span>
              {status?.llm?.enabled && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ height: 26, padding: "0 9px", fontSize: 11.5 }}
                  disabled={isEnriching}
                  onClick={handleBatchEnrich}
                >
                  {isEnriching ? t.llmEnrichingBtn : t.llmEnrichBtn}
                </button>
              )}
            </div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: status?.llm?.healthy ? "var(--gold-text)" : "var(--text-1)", margin: "4px 0" }}>
              {status?.llm?.enabled
                ? `${status.pool?.activeAccounts ?? 1} · ${status.llm.model || "LLM"}`
                : `${status?.pool?.activeAccounts ?? 0} Active`}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-2)" }}>
              {status?.llm?.enabled
                ? t.llmStatusDesc(
                    status.llm.cachedSummaries,
                    status.llm.callsToday,
                    status.llm.dailyLimit
                  )
                : t.llmNotConfigured}
            </div>
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-3)" }}>
              <Smartphone size={15} color="var(--brand-text)" /> {t.apiCardTitle}
            </div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, color: "var(--brand-text)", margin: "8px 0" }}>
              REST · RSS · PWA
            </div>
            <div style={{ fontSize: 12, color: "var(--text-2)", display: "flex", flexWrap: "wrap", gap: "5px 6px", lineHeight: 1.55 }}>
              {(
                [
                  { label: "/api/v1/news", href: "/api/v1/news" },
                  { label: "/api/v1/events", href: "/api/v1/events" },
                  { label: "/api/v1/merch", href: "/api/v1/merch" },
                  { label: "/feed.xml", href: "/feed.xml" },
                  { label: "POST /api/v1/ingest", href: null },
                ] as const
              ).map((ep) =>
                ep.href ? (
                  <a
                    key={ep.label}
                    href={ep.href}
                    target="_blank"
                    rel="noreferrer"
                    className="mono"
                    style={{
                      padding: "1px 7px",
                      borderRadius: 6,
                      background: "var(--bg-subtle)",
                      border: "1px solid var(--border)",
                      color: ep.label === "/feed.xml" ? "var(--brand-text)" : "var(--text-2)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {ep.label}
                  </a>
                ) : (
                  <code
                    key={ep.label}
                    style={{
                      padding: "1px 7px",
                      borderRadius: 6,
                      background: "var(--bg-subtle)",
                      border: "1px solid var(--border)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {ep.label}
                  </code>
                )
              )}
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800 }}>
              <Rss size={16} color="var(--brand-text)" /> {t.sourceMatrixTitle} ({filteredSources.length})
            </div>
            <div className="chip-scroll">
              {(
                [
                  ["all", `${groupCopy.all} (${COLLECTOR_SOURCES.length})`],
                  ["official", `${groupCopy.official} (${COLLECTOR_SOURCES.filter((x) => x.group === "official").length})`],
                  ["events_fan", `${groupCopy.events_fan} (${COLLECTOR_SOURCES.filter((x) => x.group === "events_fan").length})`],
                  ["merch_goods", `${groupCopy.merch_goods} (${COLLECTOR_SOURCES.filter((x) => x.group === "merch_goods").length})`],
                ] as Array<["all" | CollectorSourceGroup, string]>
              ).map(([gk, label]) => (
                <button
                  key={gk}
                  type="button"
                  className={`chip ${groupFilter === gk ? "brand-active" : ""}`}
                  onClick={() => setGroupFilter(gk)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredSources.map((s) => {
              const liveBadge = getSourceLiveBadge(s);
              return (
                <div
                  key={s.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 11,
                    background: "var(--bg-subtle)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 240, flex: 1 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                      <SourceBadge platform={s.platform} />
                      <a href={s.url} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 700 }}>
                        {s.name}
                      </a>
                      <span
                        className="mono"
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: "1px 6px",
                          borderRadius: 5,
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          color: "var(--text-3)",
                        }}
                      >
                        {groupCopy.regions[s.region]}
                      </span>
                      <span className="mono" style={{ fontSize: 11, color: "var(--text-3)" }}>
                        {s.handle}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 4 }}>{s.desc}</div>
                  </div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {liveBadge && (
                      <span className="mono hub-live-count-pill">{liveBadge}</span>
                    )}
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "4px 9px",
                        borderRadius: 6,
                        background:
                          s.mode === "live"
                            ? "var(--sky-soft)"
                            : s.mode === "pool-ready"
                            ? "var(--brand-soft)"
                            : "var(--surface)",
                        color:
                          s.mode === "live"
                            ? "var(--sky)"
                            : s.mode === "pool-ready"
                            ? "var(--brand-text)"
                            : "var(--text-2)",
                      }}
                    >
                      {s.mode === "live" ? t.modeLive : s.mode === "pool-ready" ? t.modePool : t.modeRss}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ position: "relative" }}>
            <pre className="code-pre">{poolSnippet}</pre>
            <button
              type="button"
              className="btn-secondary"
              style={{ position: "absolute", top: 10, right: 10, height: 30, fontSize: 12 }}
              onClick={() => copyText(poolSnippet, t.actionCopy)}
            >
              <Copy size={12} /> {t.actionCopy}
            </button>
          </div>
        </div>
      </section>

      <section>
        <div className="section-head" style={{ flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              {t.bookmarksTitle(savedNews.length + wishedMerch.length)}
            </h2>
            <div className="merch-seg-tabs">
              <button
                type="button"
                className={`merch-seg-btn ${savedTab === "news" ? "active" : ""}`}
                onClick={() => setSavedTab("news")}
              >
                <Bookmark size={12} /> {groupCopy.savedTabNews(savedNews.length)}
              </button>
              <button
                type="button"
                className={`merch-seg-btn ${savedTab === "wish" ? "active" : ""}`}
                onClick={() => setSavedTab("wish")}
              >
                <Heart size={12} /> {groupCopy.savedTabWish(wishedMerch.length)}
              </button>
            </div>
          </div>

          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: "none" }}
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="btn-secondary"
              style={{ height: 32, padding: "0 12px", fontSize: 12 }}
              onClick={handleExportBackup}
            >
              <Download size={13} /> {groupCopy.exportBtn}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ height: 32, padding: "0 12px", fontSize: 12 }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} /> {groupCopy.importBtn}
            </button>
          </div>
        </div>

        {savedTab === "news" ? (
          savedNews.length === 0 ? (
            <div className="panel" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text-3)" }}>
              <Bookmark size={18} />
              <span>{t.noBookmarks}</span>
            </div>
          ) : (
            <div className="news-grid">
              {savedNews.map((item) => (
                <NewsCard
                  key={item.id}
                  item={item}
                  isBookmarked={true}
                  isRead={readIds.has(item.id)}
                  onOpen={onOpenItem}
                  onToggleBookmark={onToggleBookmark}
                />
              ))}
            </div>
          )
        ) : wishedMerch.length === 0 ? (
          <div className="panel" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text-3)" }}>
            <Heart size={18} />
            <span>{groupCopy.noWishlist}</span>
          </div>
        ) : (
          <div className="merch-catalog-grid">
            {wishedMerch.map((item) => (
              <article key={item.id} className="merch-sku-card">
                <div className="merch-sku-media" onClick={() => onOpenMerch(item)}>
                  <img src={item.coverUrl} alt={item.name} loading="lazy" />
                  <div className="merch-sku-overlay">
                    <span className="badge-status">{item.merchLine === "collab" ? "联动" : "周边"}</span>
                    <button
                      type="button"
                      className="merch-heart-fab wished"
                      aria-label={groupCopy.removeWish}
                      title={groupCopy.removeWish}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWish(item.id);
                      }}
                    >
                      <Heart size={13.5} fill="currentColor" />
                    </button>
                  </div>
                </div>
                <div className="merch-sku-body" onClick={() => onOpenMerch(item)}>
                  <span className="merch-sku-series">{item.series}</span>
                  <h3 className="merch-sku-title">{item.name}</h3>
                  <div className="merch-sku-foot">
                    <span className="merch-sku-price">{item.priceText}</span>
                    <span className="mono" style={{ fontSize: 11, color: "var(--text-3)" }}>
                      {item.releaseDate}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
