"use client";

import { useCallback, useEffect, useState } from "react";

import { applyTheme, getSetting, setSetting, THEME_CHANGE_EVENT } from "@/lib/profiles";
import { DEFAULT_THEME_PREFERENCE, followsDevice, isDarkTheme, normalizeThemePreference, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme";

/// One source of truth for the theme on a page. Every control reads and writes the
/// same stored value; only System listens to the device. Changing the theme only
/// repaints: it never resubmits a form, reruns a request or moves focus.
export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(DEFAULT_THEME_PREFERENCE);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      const next = normalizeThemePreference(getSetting("theme", DEFAULT_THEME_PREFERENCE));
      setPreference(next);
      setDark(isDarkTheme(next, media.matches));
      return next;
    };
    read();
    const onDevice = () => {
      const current = normalizeThemePreference(getSetting("theme", DEFAULT_THEME_PREFERENCE));
      if (!followsDevice(current)) return;
      applyTheme(current);
      read();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      applyTheme(read());
    };
    media.addEventListener?.("change", onDevice);
    window.addEventListener(THEME_CHANGE_EVENT, read);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener?.("change", onDevice);
      window.removeEventListener(THEME_CHANGE_EVENT, read);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const choose = useCallback((next: ThemePreference) => {
    setSetting("theme", next);
  }, []);

  return { preference, dark, choose };
}
