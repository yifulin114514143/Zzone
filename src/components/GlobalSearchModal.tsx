import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarHeart,
  Clock,
  Copy,
  Flame,
  Newspaper,
  Radio,
  Search,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { getResolvedRedeemCodes } from "../industry/codes";
import { localizeCode } from "../industry/localizedData";
import type { MerchItem, NewsItem, OfflineEvent } from "../industry/types";
import { useI18n, type AppLang } from "../lib/i18n";
import { loadRecentSearches, saveRecentSearches } from "../lib/storage";
import { formatSlashMD } from "../lib/time";
import { useBodyScrollLock } from "../lib/useBodyScrollLock";

interface GlobalSearchModalProps {
  open: boolean;
  news: NewsItem[];
  events: OfflineEvent[];
  merch: MerchItem[];
  onClose: () => void;
  onSelectNews: (item: NewsItem) => void;
  onSelectEvent: (ev: OfflineEvent) => void;
  onSelectMerch: (item: MerchItem) => void;
  onCopyCode: (code: string) => void;
}

type FlatResultItem =
  | { kind: "event"; id: string; data: OfflineEvent }
  | { kind: "merch"; id: string; data: MerchItem }
  | { kind: "news"; id: string; data: NewsItem }
  | { kind: "code"; id: string; code: string; expired: boolean };

const SEARCH_EXTRA_COPY: Record<
  AppLang,
  {
    recentTitle: string;
    clearRecent: string;
    navHint: string;
    expiredBadge: string;
    fairyTitle: string;
    fairyBody: (n: number, e: number, m: number) => string;
  }
> = {
  zh: {
    recentTitle: "最近搜索",
    clearRecent: "清空",
    navHint: "↑↓ 选择 · Enter 直达 · ESC 关闭",
    expiredBadge: "已过期",
    fairyTitle: "Fairy · 绳网加密回执",
    fairyBody: (n, e, m) =>
      `主人，法厄同信号校准完毕。当前实时监听 ${n} 条官宣资讯、${e} 场线下/同人活动与 ${m} 款官方及联动周边。祝您在新艾利都探索愉快。`,
  },
  ja: {
    recentTitle: "最近の検索",
    clearRecent: "クリア",
    navHint: "↑↓ 選択 · Enter 決定 · ESC 閉じる",
    expiredBadge: "期限切れ",
    fairyTitle: "Fairy · インターノット暗号応答",
    fairyBody: (n, e, m) =>
      `マスター、パエトーン信号の校正が完了しました。現在、公式ニュース ${n} 件・イベント ${e} 件・グッズ ${m} 点をリアルタイム監視中です。`,
  },
  ko: {
    recentTitle: "최근 검색",
    clearRecent: "지우기",
    navHint: "↑↓ 이동 · Enter 열기 · ESC 닫기",
    expiredBadge: "만료됨",
    fairyTitle: "Fairy · 인터노트 암호 회신",
    fairyBody: (n, e, m) =>
      `마스터, 파에톤 신호 보정이 완료되었습니다. 현재 공식 소식 ${n}건, 행사 ${e}건, 굿즈 ${m}종을 실시간 추적 중입니다.`,
  },
  en: {
    recentTitle: "Recent Searches",
    clearRecent: "Clear",
    navHint: "↑↓ Select · Enter Open · ESC Close",
    expiredBadge: "Expired",
    fairyTitle: "Fairy · Inter-Knot Signal Ack",
    fairyBody: (n, e, m) =>
      `Master, Phaethon signal calibrated. Tracking ${n} official posts, ${e} events, and ${m} merch items live across New Eridu.`,
  },
};

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  news,
  events,
  merch,
  onClose,
  onSelectNews,
  onSelectEvent,
  onSelectMerch,
  onCopyCode,
}) => {
  const { lang, t } = useI18n();
  const extra = SEARCH_EXTRA_COPY[lang];
  const [query, setQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [activeIndex, setActiveIndex] = useState(-1);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<{
    query: string;
    lang: string;
    answer: string;
    model?: string;
    fromCache?: boolean;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useBodyScrollLock(open);

  useEffect(() => {
    setAiError(null);
    setActiveIndex(-1);
  }, [query, lang]);

  const recordSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const localizedCodes = useMemo(
    () => getResolvedRedeemCodes().map((c) => localizeCode(c, lang)),
    [lang, open]
  );

  const isFairyEasterEgg = useMemo(
    () => /^(fairy|法厄同|phaethon|邦布|bangboo|绳网暗号|eous|伊埃斯)$/i.test(query.trim()),
    [query]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        news: [] as NewsItem[],
        events: [] as OfflineEvent[],
        merch: [] as MerchItem[],
        codes: [] as typeof localizedCodes,
      };
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = (hay: string) => {
      const lower = hay.toLowerCase();
      return tokens.every((tk) => lower.includes(tk));
    };

    const matchedCodes = localizedCodes
      .filter((c) =>
        matches(`兑换码 交換コード 리딤코드 code codes polychrome 菲林 ${c.code} ${c.rewards} ${c.note} ${c.regionLabel}`)
      )
      .sort((a, b) => Number(a.status === "expired") - Number(b.status === "expired"));

    return {
      news: news
        .filter((n) => matches(`${n.title} ${n.summary} ${n.tags.join(" ")} ${n.source}`))
        .slice(0, 6),
      events: events
        .filter((e) =>
          matches(`${e.title} ${e.subtitle} ${e.city} ${e.venue} ${e.organizer} ${e.highlights.join(" ")}`)
        )
        .slice(0, 4),
      merch: merch
        .filter((m) =>
          matches(`${m.name} ${m.series} ${m.characterOrFaction} ${m.summary} ${m.channels.join(" ")}`)
        )
        .slice(0, 6),
      codes: matchedCodes,
    };
  }, [query, news, events, merch, localizedCodes]);

  const flatItems = useMemo<FlatResultItem[]>(() => {
    const list: FlatResultItem[] = [];
    for (const ev of results.events) list.push({ kind: "event", id: `ev:${ev.id}`, data: ev });
    for (const m of results.merch) list.push({ kind: "merch", id: `m:${m.id}`, data: m });
    for (const n of results.news) list.push({ kind: "news", id: `n:${n.id}`, data: n });
    for (const c of results.codes) {
      list.push({ kind: "code", id: `c:${c.code}`, code: c.code, expired: c.status === "expired" });
    }
    return list;
  }, [results]);

  const executeItem = useCallback(
    (item: FlatResultItem) => {
      recordSearch(query);
      if (item.kind === "event") {
        onClose();
        onSelectEvent(item.data);
      } else if (item.kind === "merch") {
        onClose();
        onSelectMerch(item.data);
      } else if (item.kind === "news") {
        onClose();
        onSelectNews(item.data);
      } else if (item.kind === "code") {
        onCopyCode(item.code);
        onClose();
      }
    },
    [query, recordSearch, onClose, onSelectEvent, onSelectMerch, onSelectNews, onCopyCode]
  );

  // Focus input and reset selection only when the modal opens
  useEffect(() => {
    if (!open) return;
    setActiveIndex(-1);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Keyboard navigation across flattened search results (ArrowDown / ArrowUp / Enter / Escape)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (flatItems.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
      } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < flatItems.length) {
        e.preventDefault();
        executeItem(flatItems[activeIndex]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, flatItems, activeIndex, executeItem]);

  useEffect(() => {
    if (activeIndex < 0 || activeIndex >= flatItems.length) return;
    const key = flatItems[activeIndex].id;
    rowRefs.current[key]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, flatItems]);

  if (!open) return null;

  const totalHits = flatItems.length;
  const activeKey = activeIndex >= 0 && activeIndex < flatItems.length ? flatItems[activeIndex].id : null;

  const handleAskAiSummary = async () => {
    const q = query.trim();
    if (!q || aiLoading) return;
    recordSearch(q);
    setAiLoading(true);
    setAiError(null);
    try {
      const items = [
        ...results.events.map((e) => ({
          kind: t.groupEvents,
          title: e.title,
          meta: `${e.city} · ${e.dateRange} · ${e.venue}`,
          excerpt: e.subtitle,
        })),
        ...results.merch.map((m) => ({
          kind: t.groupMerch,
          title: m.name,
          meta: `${m.priceText} · ${m.releaseDate}`,
          excerpt: m.summary,
        })),
        ...results.news.map((n) => ({
          kind: t.groupNews,
          title: n.title,
          meta: `${n.source} · ${formatSlashMD(n.publishedAt)}`,
          excerpt: n.summary,
        })),
      ];
      const res = await fetch("/api/ai/search-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, lang, items }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "AI summary failed");
      }
      setAiSummary({
        query: q,
        lang,
        answer: json.answer,
        model: json.model,
        fromCache: json.fromCache,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "LLM unavailable");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.searchAria}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet search-modal-sheet">
        <div className="search-modal-head">
          <Search size={18} color="var(--brand-text)" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="search-modal-input"
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Clear"
              onClick={() => setQuery("")}
            >
              <X size={14} />
            </button>
          )}
          <span className="kbd-hint hide-sm">ESC</span>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 32, height: 32 }}
            aria-label="Close"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: "18px 22px 24px", gap: 18 }}>
          {!query.trim() && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {recentSearches.length > 0 && (
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div className="search-group-title">
                      <Clock size={13} color="var(--text-3)" />
                      {extra.recentTitle}
                    </div>
                    <button
                      type="button"
                      className="ghost-link"
                      style={{ fontSize: 11.5, padding: "2px 6px" }}
                      onClick={() => {
                        setRecentSearches([]);
                        saveRecentSearches([]);
                      }}
                    >
                      <Trash2 size={11.5} /> {extra.clearRecent}
                    </button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                    {recentSearches.map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        className="chip"
                        onClick={() => setQuery(kw)}
                      >
                        <Clock size={11.5} color="var(--text-3)" />
                        {kw}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="search-group-title">
                  <Flame size={13} color="var(--brand-text)" />
                  {t.hotKeywordsTitle}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {t.hotKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      className="chip"
                      onClick={() => setQuery(kw)}
                    >
                      <Sparkles size={12} color="var(--brand-text)" />
                      {kw}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-3)",
                  paddingTop: 8,
                  borderTop: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span>{t.searchTip}</span>
                <span className="mono">{extra.navHint}</span>
              </div>
            </div>
          )}

          {isFairyEasterEgg && (
            <div className="fairy-ack-card" role="status">
              <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 800, color: "var(--sky)" }}>
                <Radio size={14} /> {extra.fairyTitle}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.6 }}>
                {extra.fairyBody(news.length, events.length, merch.length)}
              </div>
            </div>
          )}

          {query.trim() && totalHits === 0 && !isFairyEasterEgg && (
            <div style={{ textAlign: "center", padding: "36px 12px", color: "var(--text-3)" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-2)" }}>
                {t.noSearchHits(query)}
              </div>
              <div style={{ fontSize: 12.5, marginTop: 6 }}>{t.searchTryHint}</div>
            </div>
          )}

          {query.trim() && totalHits > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: 14,
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--brand-border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 800, color: "var(--brand-text)" }}>
                    <Sparkles size={13} />
                    {t.aiBriefTitle}
                  </span>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ height: 30, padding: "0 12px", fontSize: 12 }}
                    disabled={aiLoading}
                    onClick={handleAskAiSummary}
                  >
                    {aiLoading ? t.aiBriefLoading : t.aiBriefBtn}
                  </button>
                </div>
                {aiError && <div style={{ fontSize: 12, color: "var(--rose)" }}>{aiError}</div>}
                {aiSummary && aiSummary.query === query.trim() && aiSummary.lang === lang && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <div style={{ fontSize: 13.5, color: "var(--text-1)", lineHeight: 1.65 }}>
                      {aiSummary.answer}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: "var(--text-3)" }}>
                      {t.aiModelPrefix}
                      {aiSummary.model || "cn:deepseek-v4.1-flash"}
                      {aiSummary.fromCache ? t.aiCacheHitTag : t.aiLiveTag}
                    </div>
                  </div>
                )}
              </div>

              {results.events.length > 0 && (
                <div>
                  <div className="search-group-title">
                    <CalendarHeart size={13} color="var(--violet)" />
                    {t.groupEvents} ({results.events.length})
                  </div>
                  <div className="search-result-list">
                    {results.events.map((ev) => {
                      const rowKey = `ev:${ev.id}`;
                      const idx = flatItems.findIndex((x) => x.id === rowKey);
                      return (
                        <button
                          key={ev.id}
                          ref={(el) => {
                            rowRefs.current[rowKey] = el;
                          }}
                          type="button"
                          className={`search-result-row ${activeKey === rowKey ? "is-active" : ""}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem({ kind: "event", id: rowKey, data: ev })}
                        >
                          <img src={ev.coverUrl} alt={ev.title} className="search-row-thumb" />
                          <div className="search-row-main">
                            <strong>{ev.title}</strong>
                            <span className="search-row-sub">
                              {ev.city} · {ev.dateRange} · {ev.venue}
                            </span>
                          </div>
                          <span className="search-row-action">{t.actionPhotos}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.merch.length > 0 && (
                <div>
                  <div className="search-group-title">
                    <ShoppingBag size={13} color="var(--brand-text)" />
                    {t.groupMerch} ({results.merch.length})
                  </div>
                  <div className="search-result-list">
                    {results.merch.map((m) => {
                      const rowKey = `m:${m.id}`;
                      const idx = flatItems.findIndex((x) => x.id === rowKey);
                      return (
                        <button
                          key={m.id}
                          ref={(el) => {
                            rowRefs.current[rowKey] = el;
                          }}
                          type="button"
                          className={`search-result-row ${activeKey === rowKey ? "is-active" : ""}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem({ kind: "merch", id: rowKey, data: m })}
                        >
                          <img src={m.coverUrl} alt={m.name} className="search-row-thumb" />
                          <div className="search-row-main">
                            <strong>{m.name}</strong>
                            <span className="search-row-sub">
                              {m.merchLine === "collab"
                                ? lang === "zh"
                                  ? "品牌联动"
                                  : lang === "ja"
                                  ? "コラボ"
                                  : lang === "ko"
                                  ? "콜라보"
                                  : "Collab"
                                : lang === "zh"
                                ? "游戏周边"
                                : lang === "ja"
                                ? "公式グッズ"
                                : lang === "ko"
                                ? "공식 굿즈"
                                : "Game Merch"}
                              {" · "}
                              {m.series} · {m.priceText}
                              {m.gallery.length > 1 ? ` · ${t.photosCount(m.gallery.length)}` : ""}
                            </span>
                          </div>
                          <span className="search-row-action">{t.actionDetail}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.news.length > 0 && (
                <div>
                  <div className="search-group-title">
                    <Newspaper size={13} color="var(--sky)" />
                    {t.groupNews} ({results.news.length})
                  </div>
                  <div className="search-result-list">
                    {results.news.map((n) => {
                      const rowKey = `n:${n.id}`;
                      const idx = flatItems.findIndex((x) => x.id === rowKey);
                      return (
                        <button
                          key={n.id}
                          ref={(el) => {
                            rowRefs.current[rowKey] = el;
                          }}
                          type="button"
                          className={`search-result-row ${activeKey === rowKey ? "is-active" : ""}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem({ kind: "news", id: rowKey, data: n })}
                        >
                          {n.coverUrl && (
                            <img src={n.coverUrl} alt={n.title} className="search-row-thumb" />
                          )}
                          <div className="search-row-main">
                            <strong>{n.title}</strong>
                            <span className="search-row-sub">
                              {n.source} · {formatSlashMD(n.publishedAt)}
                            </span>
                          </div>
                          <span className="search-row-action">{t.actionRead}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.codes.length > 0 && (
                <div>
                  <div className="search-group-title">
                    <Ticket size={13} color="var(--brand-text)" />
                    {t.groupCodes} ({results.codes.length})
                  </div>
                  <div className="search-result-list">
                    {results.codes.map((c) => {
                      const rowKey = `c:${c.code}`;
                      const idx = flatItems.findIndex((x) => x.id === rowKey);
                      const isExpired = c.status === "expired";
                      return (
                        <button
                          key={c.code}
                          ref={(el) => {
                            rowRefs.current[rowKey] = el;
                          }}
                          type="button"
                          className={`search-result-row ${activeKey === rowKey ? "is-active" : ""}`}
                          style={isExpired ? { opacity: 0.56 } : undefined}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            executeItem({ kind: "code", id: rowKey, code: c.code, expired: isExpired })
                          }
                        >
                          <div className="search-row-main">
                            <strong
                              className="mono"
                              style={{
                                color: isExpired ? "var(--text-3)" : "var(--brand-text)",
                                textDecoration: isExpired ? "line-through" : "none",
                              }}
                            >
                              {c.code}
                            </strong>
                            <span className="search-row-sub">
                              {c.rewards} · {c.regionLabel}
                            </span>
                          </div>
                          <span className="search-row-action">
                            {isExpired ? (
                              extra.expiredBadge
                            ) : (
                              <>
                                <Copy size={12} /> {t.actionCopy}
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: "var(--text-3)",
                  paddingTop: 8,
                  borderTop: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "flex-end",
                }}
              >
                {extra.navHint}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
