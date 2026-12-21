export type ThemePreference = "auto" | "light" | "dark";

export const DEFAULT_THEME_PREFERENCE: ThemePreference = "dark";

/// The stored key. "auto" stays the stored value for System so older saves keep working.
export const THEME_STORAGE_KEY = "arcrun:setting:theme";

export function normalizeThemePreference(value: string | null | undefined): ThemePreference {
  return value === "light" || value === "dark" || value === "auto" ? value : DEFAULT_THEME_PREFERENCE;
}

export function isDarkTheme(preference: ThemePreference, systemPrefersDark: boolean): boolean {
  return preference === "dark" || (preference === "auto" && systemPrefersDark);
}

export function nextThemePreference(preference: ThemePreference): ThemePreference {
  if (preference === "auto") return "dark";
  if (preference === "dark") return "light";
  return "auto";
}

/// What people see. The stored "auto" is shown as System.
export function themeLabel(preference: ThemePreference): "Dark" | "Light" | "System" {
  return preference === "auto" ? "System" : preference === "light" ? "Light" : "Dark";
}

export const THEME_OPTIONS: readonly { value: ThemePreference; label: string; hint: string }[] = [
  { value: "dark", label: "Dark", hint: "Dark surfaces and light text" },
  { value: "light", label: "Light", hint: "Light surfaces and dark text" },
  { value: "auto", label: "System", hint: "Follow this device" },
];

/// Only System tracks the device. Dark and Light ignore device changes.
export function followsDevice(preference: ThemePreference): boolean {
  return preference === "auto";
}

/// The inline first-paint script. It runs before the page paints in every deployment,
/// so a saved Light or System choice never flashes dark first.
export function themeBootScript(): string {
  return `(function(){try{var s=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var p=s==="light"||s==="dark"||s==="auto"?s:${JSON.stringify(DEFAULT_THEME_PREFERENCE)};var m=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var d=p==="dark"||(p==="auto"&&m);var r=document.documentElement;r.classList.toggle("dark",!!d);r.style.colorScheme=d?"dark":"light";}catch(e){document.documentElement.classList.add("dark");}})();`;
}
