import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Images,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getActiveRedeemCodes } from "../industry/codes";
import { MERCH_CAT_META } from "../industry/merch";
import { COLLECTOR_SOURCES } from "../industry/site";
import type {
  MerchItem,
  NavTab,
  NewsItem,
  OfflineEvent,
  SourcePlatformKey,
} from "../industry/types";
import { MERCH_CADENCE_LABELS, MERCH_CAT_LABELS, PLATFORM_LABELS, useI18n, type AppLang } from "../lib/i18n";
import {
  getCoverAssetKey,
  partitionAndSortEvents,
  partitionAndSortMerch,
  pickDiverseHomeNews,
  sortNewsByPriority,
} from "../lib/ranking";
import { formatSlashMD } from "../lib/time";
import { LiveCountdownGrid } from "../components/LiveCountdownGrid";
import { NewsCard } from "../components/NewsCard";
import { RedeemCodesStrip } from "../components/RedeemCodesBar";
import { SOURCE_PLATFORM_META, SourceBadge } from "../components/SourceIcon";

interface HomeViewProps {
  news: NewsItem[];
  events: OfflineEvent[];
  merch: MerchItem[];
  bookmarks: Set<string>;
  readIds: Set<string>;
  onOpenItem: (item: NewsItem) => void;
  onOpenEvent: (ev: OfflineEvent) => void;
  onOpenMerch: (item: MerchItem) => void;
  onCopyCode: (code: string) => void;
  onOpenCodes: () => void;
  onToggleBookmark: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
}

interface HeroFeatureSlide {
  id: string;
  tag: string;
  source: SourcePlatformKey;
  dateLabel: string;
  title: string;
  summary: string;
  coverUrl: string;
  ctaLabel: string;
  onClick: () => void;
}

const HOME_DYNAMIC_COPY: Record<
  AppLang,
  {
    v34LiveTag: string;
    v34LiveDate: string;
    latestOfficialTag: string;
    latestOfficialCta: string;
    ongoingEventTag: string;
    upcomingEventTag: string;
    eventCta: string;
    cdTabEvent: string;
    cdTabBonus: string;
    cdEventLivePrefix: string;
    cdEventEndHint: string;
    cdCodeTitle: (code: string) => string;
    cdCodeSub: string;
    cdV34LiveBadge: string;
    cdOngoingBadge: string;
  }
> = {
  zh: {
    v34LiveTag: "现已上线 · 3.4 新版本",
    v34LiveDate: "2026/12/02 已正式更新",
    latestOfficialTag: "官方最新速递",
    latestOfficialCta: "阅读官方完整情报",
    ongoingEventTag: "火热进行中 · 线下活动",
    upcomingEventTag: "即将开启 · 重点活动",
    eventCta: "查看活动详情与官图",
    cdTabEvent: "近期活动",
    cdTabBonus: "福利截止",
    cdEventLivePrefix: "进行中 · ",
    cdEventEndHint: "距活动结束",
    cdCodeTitle: (code) => `限时兑换码 ${code} 即将截止`,
    cdCodeSub: "点击打开兑换码专区一键复制",
    cdV34LiveBadge: "3.4「长日终尽」现已上线 · 登录即领知更鸟",
    cdOngoingBadge: "活动火热进行中",
  },
  ja: {
    v34LiveTag: "配信中 · Ver.3.4",
    v34LiveDate: "2026/12/02 リリース済み",
    latestOfficialTag: "最新公式ニュース",
    latestOfficialCta: "公式詳細を読む",
    ongoingEventTag: "開催中 · オフライン",
    upcomingEventTag: "開催予定 · 注目イベント",
    eventCta: "イベント詳細・画像を見る",
    cdTabEvent: "注目イベント",
    cdTabBonus: "特典締切",
    cdEventLivePrefix: "開催中 · ",
    cdEventEndHint: "終了まで",
    cdCodeTitle: (code) => `交換コード ${code} 終了まで`,
    cdCodeSub: "クリックしてコード一覧からコピー",
    cdV34LiveBadge: "Ver.3.4 配信中・ログインでロビン獲得",
    cdOngoingBadge: "ただいま開催中",
  },
  ko: {
    v34LiveTag: "출시 완료 · 3.4 버전",
    v34LiveDate: "2026/12/02 정식 업데이트",
    latestOfficialTag: "최신 공식 소식",
    latestOfficialCta: "공식 공지 자세히 보기",
    ongoingEventTag: "진행 중 · 오프라인",
    upcomingEventTag: "개최 예정 · 주요 행사",
    eventCta: "행사 상세 및 이미지 보기",
    cdTabEvent: "예정 행사",
    cdTabBonus: "혜택 마감",
    cdEventLivePrefix: "진행 중 · ",
    cdEventEndHint: "종료까지",
    cdCodeTitle: (code) => `리딤코드 ${code} 마감 임박`,
    cdCodeSub: "클릭하여 리딤코드 창에서 바로 복사",
    cdV34LiveBadge: "3.4 버전 출시 완료 · 로그인 시 로빈 지급",
    cdOngoingBadge: "행사 진행 중",
  },
  en: {
    v34LiveTag: "Now Live · Ver.3.4",
    v34LiveDate: "Released 2026/12/02",
    latestOfficialTag: "Latest Official Drop",
    latestOfficialCta: "Read Full Official Post",
    ongoingEventTag: "Happening Now · Event",
    upcomingEventTag: "Upcoming · Featured Event",
    eventCta: "View Event & Gallery",
    cdTabEvent: "Next Event",
    cdTabBonus: "Code Cutoff",
    cdEventLivePrefix: "Live · ",
    cdEventEndHint: "Ends",
    cdCodeTitle: (code) => `Limited Code ${code} Cutoff`,
    cdCodeSub: "Click to open codes & copy in one tap",
    cdV34LiveBadge: "Ver.3.4 Is Live — Claim Free Robin on Login",
    cdOngoingBadge: "Event Currently Live",
  },
};

const V34_LAUNCH_ISO = "2026-12-02T11:00:00+08:00";

export const HomeView: React.FC<HomeViewProps> = ({
  news,
  events,
  merch,
  bookmarks,
  readIds,
  onOpenItem,
  onOpenEvent,
  onOpenMerch,
  onCopyCode,
  onOpenCodes,
  onToggleBookmark,
  onNavigate,
}) => {
  const { lang, t } = useI18n();
  const dyn = HOME_DYNAMIC_COPY[lang];
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const nowMs = Date.now();
  const isV34Live = nowMs >= new Date(V34_LAUNCH_ISO).getTime();

  const { active: sortedActiveEvents } = useMemo(
    () => partitionAndSortEvents(events),
    [events]
  );

  const prioritizedNews = useMemo(() => sortNewsByPriority(news), [news]);

  // Pick the latest 3.4 official highlight post (prefer newly synced 3.4 content overview if available)
  const v34News = useMemo(
    () =>
      prioritizedNews.find((n) => /3\.4.*内容一览|长日终尽.*一览|3\.4.*Overview/i.test(n.title)) ??
      news.find((n) => n.id.includes("167400")) ??
      prioritizedNews.find((n) => /3\.4|长日终尽|ついには長き|긴 나날의 끝자락|Finality/i.test(n.title)) ??
      news[0],
    [news, prioritizedNews]
  );

  // Pick next upcoming/ongoing event for dynamic Hero & Countdown
  const nextCountdownEvent = useMemo(() => {
    const now = Date.now();
    // Prefer an upcoming event first, otherwise an ongoing event with a future endAt
    const futureStarts = sortedActiveEvents
      .filter((e) => {
        const st = new Date(e.startAt).getTime();
        return !Number.isNaN(st) && st > now;
      })
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    if (futureStarts.length > 0) return futureStarts[0];

    const ongoingWithEnd = sortedActiveEvents.find((e) => {
      if (!e.endAt) return false;
      const en = new Date(e.endAt).getTime();
      return !Number.isNaN(en) && en > now;
    });
    return ongoingWithEnd ?? sortedActiveEvents[0] ?? events[0];
  }, [sortedActiveEvents, events]);

  // Pick nearest expiring active redeem code (non-permanent) for dynamic bonus countdown
  const nextExpiringCode = useMemo(() => {
    const now = Date.now();
    return getActiveRedeemCodes(now)
      .filter((c) => c.expiresAt && c.expiresAt !== "PERMANENT")
      .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime())[0] ?? null;
  }, []);

  const [dockCountdownMode, setDockCountdownMode] = useState<"event" | "bonus">(() =>
    nextCountdownEvent ? "event" : "bonus"
  );

  const heroSlides = useMemo<HeroFeatureSlide[]>(() => {
    const slides: HeroFeatureSlide[] = [];
    const usedKeys = new Set<string>();
    const v34Cover =
      "https://upload-bbs.miyoushe.com/upload/2026/11/20/152039148/ddfd51de59193228f2908db0117219c8_5852735675604532366.png";

    // Slide 1: Version 3.4 (automatically transitions from "Coming Soon" -> "Now Live" after launch)
    if (v34News) {
      usedKeys.add(getCoverAssetKey(v34Cover));
      slides.push({
        id: "hero-v34",
        tag: isV34Live ? dyn.v34LiveTag : t.heroV34Tag,
        source: lang === "ja" ? "zzz-jp" : "hoyoverse",
        dateLabel: isV34Live ? dyn.v34LiveDate : t.heroV34Date,
        title: t.heroV34Title,
        summary: t.heroV34Summary,
        coverUrl: v34Cover,
        ctaLabel: t.heroV34Cta,
        onClick: () => onOpenItem(v34News),
      });
    }

    // Slide 2: Latest fresh live official headline with crisp cover art (keeps Hero perpetually fresh!)
    const freshLiveHeadline = prioritizedNews.find((n) => {
      if (!n.isLiveOfficial || !n.coverUrl) return false;
      if (v34News && n.id === v34News.id) return false;
      const key = getCoverAssetKey(n.coverUrl);
      if (!key || usedKeys.has(key)) return false;
      return !/生日快乐|壁纸|Birthday|Wallpaper/i.test(n.title);
    });
    if (freshLiveHeadline && freshLiveHeadline.coverUrl) {
      usedKeys.add(getCoverAssetKey(freshLiveHeadline.coverUrl));
      slides.push({
        id: `hero-live-${freshLiveHeadline.id}`,
        tag: dyn.latestOfficialTag,
        source: freshLiveHeadline.sourcePlatform,
        dateLabel: `${freshLiveHeadline.source} · ${formatSlashMD(freshLiveHeadline.publishedAt)}`,
        title: freshLiveHeadline.title,
        summary: freshLiveHeadline.summary,
        coverUrl: freshLiveHeadline.coverUrl,
        ctaLabel: dyn.latestOfficialCta,
        onClick: () => onOpenItem(freshLiveHeadline),
      });
    }

    // Slide 3: Top active offline/major event (never labels already-ended past events as "Coming Soon")
    const spotlightEvent = sortedActiveEvents.find((ev) => {
      const key = getCoverAssetKey(ev.coverUrl);
      return ev.coverUrl && (!key || !usedKeys.has(key));
    });
    if (spotlightEvent) {
      const evStarted = Date.now() >= new Date(spotlightEvent.startAt).getTime();
      usedKeys.add(getCoverAssetKey(spotlightEvent.coverUrl));
      slides.push({
        id: `hero-ev-${spotlightEvent.id}`,
        tag: evStarted ? dyn.ongoingEventTag : dyn.upcomingEventTag,
        source: spotlightEvent.sourcePlatform,
        dateLabel: `${spotlightEvent.city} · ${spotlightEvent.dateRange}`,
        title: spotlightEvent.title,
        summary: spotlightEvent.subtitle,
        coverUrl: spotlightEvent.coverUrl,
        ctaLabel: dyn.eventCta,
        onClick: () => onOpenEvent(spotlightEvent),
      });
    }

    return slides;
  }, [lang, t, dyn, isV34Live, v34News, prioritizedNews, sortedActiveEvents, onOpenItem, onOpenEvent]);

  // Pause auto-advance while pointer hovers over Hero so users never misclick a shifting slide
  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroPaused]);

  const activeSlide = heroSlides[slideIdx % Math.max(1, heroSlides.length)];

  const upcomingEventsOnly = useMemo(
    () => sortedActiveEvents.slice(0, 4),
    [sortedActiveEvents]
  );

  const freshMerchOnly = useMemo(() => {
    // Strictly show pure official game merch on Discover (keep brand collabs cleanly separated on Merch -> Brand Collabs)
    const pureGameMerch = merch.filter((m) => m.merchLine !== "collab" && !m.mihoyogiftId);
    const { active: sorted } = partitionAndSortMerch(pureGameMerch);
    return sorted.slice(0, 3);
  }, [merch]);

  // Right-dock 3 headlines: diverse topics (no 3x identical Ver.3.4 lines)
  const dockFeedHeadlines = useMemo(
    () => pickDiverseHomeNews(prioritizedNews, [], 3),
    [prioritizedNews]
  );

  // Bottom 6 news cards: deduplicated across visual clusters AND never reusing Hero/Event/Merch cover art
  const latestNewsOnly = useMemo(() => {
    const usedCovers = [
      ...heroSlides.map((s) => s.coverUrl),
      ...upcomingEventsOnly.map((e) => e.coverUrl),
      ...freshMerchOnly.map((m) => m.coverUrl),
    ];
    return pickDiverseHomeNews(prioritizedNews, usedCovers, 6);
  }, [prioritizedNews, heroSlides, upcomingEventsOnly, freshMerchOnly]);

  const dockTarget = useMemo(() => {
    if (dockCountdownMode === "event" && nextCountdownEvent) {
      const now = Date.now();
      const startMs = new Date(nextCountdownEvent.startAt).getTime();
      const isOngoing = !Number.isNaN(startMs) && now >= startMs;
      const targetIso = isOngoing
        ? nextCountdownEvent.endAt || nextCountdownEvent.startAt
        : nextCountdownEvent.startAt;
      return {
        title: `${isOngoing ? dyn.cdEventLivePrefix : ""}${nextCountdownEvent.title}`,
        at: targetIso,
        sub: isOngoing
          ? `${dyn.cdEventEndHint} · ${nextCountdownEvent.city}`
          : `${nextCountdownEvent.city} · ${nextCountdownEvent.venue}`,
        expiredLabel: dyn.cdOngoingBadge,
        onClick: () => onOpenEvent(nextCountdownEvent),
      };
    }

    if (nextExpiringCode) {
      return {
        title: dyn.cdCodeTitle(nextExpiringCode.code),
        at: nextExpiringCode.expiresAt,
        sub: `${nextExpiringCode.rewards.split("·")[0].trim()} · ${dyn.cdCodeSub}`,
        expiredLabel: dyn.cdV34LiveBadge,
        onClick: onOpenCodes,
      };
    }

    return {
      title: t.cdV34Title,
      at: V34_LAUNCH_ISO,
      sub: t.cdV34Sub,
      expiredLabel: dyn.cdV34LiveBadge,
      onClick: () => v34News && onOpenItem(v34News),
    };
  }, [
    dockCountdownMode,
    nextCountdownEvent,
    nextExpiringCode,
    dyn,
    t,
    v34News,
    onOpenEvent,
    onOpenCodes,
    onOpenItem,
  ]);

  return (
    <>
      <section className="hero-bento" aria-label="Featured Upcoming">
        {activeSlide && (
          <div
            className={`hero-stage ${heroPaused ? "is-paused" : ""}`}
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
          >
            <img
              key={activeSlide.id}
              src={activeSlide.coverUrl}
              alt={activeSlide.title}
              className="hero-bg-img"
            />
            <div className="hero-scrim" />

            <div className="hero-top-bar">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="hero-tag-glass">{activeSlide.tag}</span>
                <SourceBadge platform={activeSlide.source} />
              </div>

              <div className="hero-arrows">
                <button
                  type="button"
                  className="hero-arrow-btn"
                  aria-label="Prev"
                  onClick={() =>
                    setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                  }
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="hero-arrow-btn"
                  aria-label="Next"
                  onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="hero-content">
              <div className="mono" style={{ fontSize: 12, color: "rgba(255,255,255,0.78)" }}>
                {activeSlide.dateLabel}
              </div>

              <h1 className="hero-headline" onClick={activeSlide.onClick}>
                {activeSlide.title}
              </h1>

              <p className="hero-summary">{activeSlide.summary}</p>

              <div className="hero-footer">
                <button type="button" className="btn-primary" onClick={activeSlide.onClick}>
                  {activeSlide.ctaLabel} <ArrowRight size={15} />
                </button>

                <div className="hero-dots" role="tablist">
                  {heroSlides.map((sl, idx) => {
                    const isActive = idx === slideIdx % heroSlides.length;
                    return (
                      <button
                        key={sl.id}
                        type="button"
                        className={`hero-dot ${isActive ? "active" : ""}`}
                        onClick={() => setSlideIdx(idx)}
                        aria-label={sl.tag}
                      >
                        {isActive && <span key={`${sl.id}-${slideIdx}`} className="hero-dot-fill" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="hero-dock">
          <div className="dock-card highlight">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 800,
                  color: "var(--brand-text)",
                }}
              >
                <CalendarClock size={14} /> {t.dualCountdownTitle}
              </span>
              <div style={{ display: "inline-flex", gap: 4 }}>
                <button
                  type="button"
                  className={`chip ${dockCountdownMode === "event" ? "brand-active" : ""}`}
                  style={{ padding: "3px 9px", fontSize: 11 }}
                  onClick={() => setDockCountdownMode("event")}
                >
                  {dyn.cdTabEvent}
                </button>
                <button
                  type="button"
                  className={`chip ${dockCountdownMode === "bonus" ? "brand-active" : ""}`}
                  style={{ padding: "3px 9px", fontSize: 11 }}
                  onClick={() => setDockCountdownMode("bonus")}
                >
                  {nextExpiringCode ? dyn.cdTabBonus : t.cdTabV34}
                </button>
              </div>
            </div>

            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                lineHeight: 1.35,
                cursor: "pointer",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
              onClick={dockTarget.onClick}
            >
              {dockTarget.title}
            </div>

            <LiveCountdownGrid targetIso={dockTarget.at} expiredLabel={dockTarget.expiredLabel} />

            <div style={{ fontSize: 12, color: "var(--text-2)", display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {dockTarget.sub}
              </span>
              <span className="mono" style={{ flexShrink: 0 }}>{formatSlashMD(dockTarget.at)}</span>
            </div>
          </div>

          <div className="dock-card" style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 700, color: "var(--text-1)" }}>
                <span className="live-dot-quiet" />
                {t.multiSourceTitle}
              </span>
              <button
                type="button"
                className="ghost-link"
                style={{ padding: "2px 8px", fontSize: 12 }}
                onClick={() => onNavigate("hub")}
              >
                {t.poolStatusLink}
              </button>
            </div>

            <div className="dock-source-line">
              {COLLECTOR_SOURCES.slice(0, 5)
                .map((src) => PLATFORM_LABELS[lang]?.[src.platform] || SOURCE_PLATFORM_META[src.platform]?.short)
                .join(" · ")}
            </div>

            <div className="mini-feed-list" style={{ marginTop: 2 }}>
              {dockFeedHeadlines.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mini-feed-row"
                  onClick={() => onOpenItem(item)}
                >
                  <span className="mini-feed-time">{formatSlashMD(item.publishedAt)}</span>
                  <span className="mini-feed-title">{item.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <RedeemCodesStrip onCopyCode={onCopyCode} onOpenModal={onOpenCodes} />

      <section aria-label={t.homeUpcomingTitle}>
        <div className="section-head">
          <div className="section-title-group">
            <h2 className="section-title">{t.homeUpcomingTitle}</h2>
          </div>
          <button type="button" className="ghost-link" onClick={() => onNavigate("events")}>
            {t.viewAllEvents} ({events.length}) <ArrowRight size={14} />
          </button>
        </div>

        <div className="grid-2">
          {upcomingEventsOnly.map((ev) => (
            <article key={ev.id} className="event-card">
              <div
                className="merch-photo-wrap"
                style={{ aspectRatio: "16 / 9" }}
                onClick={() => onOpenEvent(ev)}
              >
                <img src={ev.coverUrl} alt={ev.title} loading="lazy" />
                <div className="merch-photo-scrim" />
                <div className="media-overlay-top">
                  <span className={ev.official ? "badge-official" : "badge-unofficial"}>
                    {ev.official ? <ShieldCheck size={11.5} /> : <Users size={11.5} />}
                    {ev.official ? t.officialMajorBadge : t.fanEventBadge}
                  </span>
                  {ev.gallery.length > 1 && (
                    <span className="photo-count-pill">
                      <Images size={11} /> {t.photosCount(ev.gallery.length)}
                    </span>
                  )}
                </div>
                <div className="merch-photo-bottom">
                  <span className="mono" style={{ fontSize: 11.5, color: "rgba(255,255,255,0.88)", fontWeight: 600 }}>
                    {ev.city} · {ev.dateRange}
                  </span>
                </div>
              </div>

              <div style={{ padding: "15px 18px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
                <h3
                  style={{ margin: 0, fontSize: 16, fontWeight: 800, lineHeight: 1.38, cursor: "pointer" }}
                  onClick={() => onOpenEvent(ev)}
                >
                  {ev.title}
                </h3>
                <div style={{ fontSize: 12.5, color: "var(--text-3)", display: "flex", alignItems: "center", gap: 6 }}>
                  <MapPin size={12.5} color="var(--text-3)" />
                  {ev.venue}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-label={t.homeMerchTitle}>
        <div className="section-head">
          <div className="section-title-group">
            <h2 className="section-title">{t.homeMerchTitle}</h2>
          </div>
          <button type="button" className="ghost-link" onClick={() => onNavigate("merch")}>
            {t.enterMerchLink(merch.length)} <ArrowRight size={14} />
          </button>
        </div>

        <div className="merch-grid">
          {freshMerchOnly.map((item) => {
            const catMeta = MERCH_CAT_META[item.category];
            const pillLabel =
              item.cadence === "fes_drop" || item.cadence === "version_drop"
                ? MERCH_CADENCE_LABELS[lang][item.cadence]
                : MERCH_CAT_LABELS[lang][item.category];
            return (
              <article key={item.id} className="merch-card">
                <div className="merch-photo-wrap" onClick={() => onOpenMerch(item)}>
                  <img src={item.coverUrl} alt={item.name} loading="lazy" />
                  <div className="merch-photo-scrim" />
                  <div className="media-overlay-top">
                    <span className="cat-pill">
                      <span className="cat-dot" style={{ "--cc": catMeta.color } as React.CSSProperties} />
                      {pillLabel}
                    </span>
                    {item.gallery.length > 1 && (
                      <span className="photo-count-pill">
                        <Images size={11} /> {t.photosCount(item.gallery.length)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="merch-card-body">
                  <div className="merch-card-kicker">
                    <span className="merch-card-series">{item.characterOrFaction}</span>
                  </div>
                  <h3 style={{ margin: 0 }}>
                    <button
                      type="button"
                      className="news-title"
                      style={{ fontSize: 15 }}
                      onClick={() => onOpenMerch(item)}
                    >
                      {item.name}
                    </button>
                  </h3>
                  <div className="merch-card-foot">
                    <span className="merch-price" style={{ fontSize: 16.5 }}>
                      {item.priceText}
                    </span>
                    <button
                      type="button"
                      className="ghost-link"
                      style={{ fontSize: 12, padding: "2px 6px" }}
                      onClick={() => onOpenMerch(item)}
                    >
                      {t.viewMultiPhoto}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-label={t.homeNewsTitle}>
        <div className="section-head">
          <div className="section-title-group">
            <h2 className="section-title">{t.homeNewsTitle}</h2>
          </div>
          <button type="button" className="ghost-link" onClick={() => onNavigate("feed")}>
            {t.allNewsLink(news.length)} <ArrowRight size={14} />
          </button>
        </div>

        <div className="news-grid">
          {latestNewsOnly.map((item) => (
            <NewsCard
              key={item.id}
              item={item}
              isBookmarked={bookmarks.has(item.id)}
              isRead={readIds.has(item.id)}
              onOpen={onOpenItem}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      </section>
    </>
  );
};
