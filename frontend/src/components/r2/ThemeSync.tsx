"use client";

import { useThemePreference } from "@/hooks/useThemePreference";

/// Mounted once in the root layout so a System choice follows the device on every
/// page, including pages without a theme control. Renders nothing.
export function ThemeSync() {
  useThemePreference();
  return null;
}
