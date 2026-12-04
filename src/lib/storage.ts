import type { AppLang } from "./i18n";

const BOOKMARKS_KEY = "zz:bookmarks";
const READ_KEY = "zz:read";
const WISHLIST_KEY = "zz:merch-wishlist";
const THEME_KEY = "zz:theme";
const LANG_KEY = "zz:lang";

export type ThemeMode = "dark" | "light";

export function loadLang(): AppLang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === "zh" || v === "ja" || v === "ko" || v === "en") return v;
  } catch {
    // ignore
  }
  return "zh";
}

export function saveLang(lang: AppLang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
  const map: Record<AppLang, string> = { zh: "zh-CN", ja: "ja", ko: "ko", en: "en" };
  document.documentElement.setAttribute("lang", map[lang]);
}

export function loadTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {
    // ignore
  }
  return "dark";
}

let themePersistTimer: number | null = null;

export function getActiveTheme(): ThemeMode {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "light" || attr === "dark") return attr;
  return loadTheme();
}

export function saveTheme(theme: ThemeMode, immediatePersist = false) {
  if (document.documentElement.getAttribute("data-theme") !== theme) {
    document.documentElement.setAttribute("data-theme", theme);
  }

  const commitSideEffects = () => {
    try {
      if (localStorage.getItem(THEME_KEY) !== theme) {
        localStorage.setItem(THEME_KEY, theme);
      }
    } catch {
      // ignore
    }
    if (document.documentElement.style.colorScheme !== theme) {
      document.documentElement.style.colorScheme = theme;
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    const targetColor = theme === "dark" ? "#0b0c11" : "#f6f7fa";
    if (meta && meta.getAttribute("content") !== targetColor) {
      meta.setAttribute("content", targetColor);
    }
  };

  if (themePersistTimer !== null) {
    window.clearTimeout(themePersistTimer);
    themePersistTimer = null;
  }

  if (immediatePersist) {
    commitSideEffects();
  } else {
    // Debounce disk I/O and macOS browser titlebar theme-color repaint during rapid clicks
    themePersistTimer = window.setTimeout(() => {
      themePersistTimer = null;
      commitSideEffects();
    }, 180);
  }
}

export function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveIdSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

export const storageKeys = {
  bookmarks: BOOKMARKS_KEY,
  read: READ_KEY,
  wishlist: WISHLIST_KEY,
};
