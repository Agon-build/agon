import { introBootScript } from "@/lib/agon/intro";
import { themeBootScript } from "@/lib/theme";

/// Inline script that applies the saved theme before the page paints, in every
/// deployment. Dark is the default when nothing is saved; a saved Light or System
/// choice is honoured on the first frame, so there is no dark flash on reload.
/// It also hides an opening animation this session has already seen.
///
/// next/script with strategy="beforeInteractive" doesn't run early enough to dodge
/// the flash, so the script is inlined into <head>.
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeBootScript() + introBootScript() }} />;
}
