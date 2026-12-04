import React, { useEffect, useState } from "react";
import { useI18n } from "../lib/i18n";
import { getCountdown } from "../lib/time";

interface LiveCountdownGridProps {
  targetIso: string;
  expiredLabel?: string;
}

export const LiveCountdownGrid: React.FC<LiveCountdownGridProps> = ({
  targetIso,
  expiredLabel,
}) => {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());

  const cd = getCountdown(targetIso, now);

  // Stop ticking immediately once target is reached to save CPU / battery
  useEffect(() => {
    setNow(Date.now());
    const targetMs = new Date(targetIso).getTime();
    if (Number.isNaN(targetMs) || targetMs <= Date.now()) return;
    const id = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= targetMs) {
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (cd.expired && expiredLabel) {
    return (
      <div className="cd-live-banner" aria-label={expiredLabel}>
        <span className="cd-live-dot" aria-hidden="true" />
        <span>{expiredLabel}</span>
      </div>
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="cd-grid" aria-label="Live Countdown">
      <div className="cd-box">
        <span className="cd-num">{pad(cd.days)}</span>
        <span className="cd-lbl">{t.cdUnits[0]}</span>
      </div>
      <div className="cd-box">
        <span className="cd-num">{pad(cd.hours)}</span>
        <span className="cd-lbl">{t.cdUnits[1]}</span>
      </div>
      <div className="cd-box">
        <span className="cd-num">{pad(cd.minutes)}</span>
        <span className="cd-lbl">{t.cdUnits[2]}</span>
      </div>
      <div className={`cd-box cd-box-sec ${cd.urgent48h ? "is-urgent" : ""}`}>
        <span className="cd-num" style={{ color: cd.urgent48h ? "var(--brand-text)" : "var(--gold-text)" }}>
          {pad(cd.seconds)}
        </span>
        <span className="cd-lbl">{t.cdUnits[3]}</span>
      </div>
    </div>
  );
};
