/// The opening over the landing page (components/agon/AgonIntro.tsx). The same two times are in
/// globals.css, where the movement is.
export const INTRO_OPEN_AT_MS = 2400;
export const INTRO_PART_MS = 900;

/// Once in a browser session, before the landing page. ?intro=1 plays it again.
export function introPlays(input: { entered: boolean; forced: boolean }): boolean {
  return input.forced || !input.entered;
}

type SessionStore = Pick<Storage, "getItem" | "setItem">;
const ENTERED_KEY = "agon.entered";
let entered = false;

function session(): SessionStore | null {
  try { return typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; }
}

/// Called by the header on every Agon page: the person is in.
export function markEntered(store: SessionStore | null = session()): void {
  entered = true;
  try { store?.setItem(ENTERED_KEY, "1"); } catch { /* storage is blocked: this page load still remembers */ }
}

export function readEntered(store: SessionStore | null = session()): boolean {
  try { return store?.getItem(ENTERED_KEY) === "1"; } catch { return false; }
}

export function enteredThisSession(): boolean {
  return entered || readEntered();
}

/// Runs in <head> before the first paint, so a reload never shows a frame of an opening already seen.
export function introBootScript(): string {
  return `(function(){try{if(window.sessionStorage.getItem(${JSON.stringify(ENTERED_KEY)})==="1"&&!/[?&]intro=1(&|$)/.test(window.location.search))document.documentElement.setAttribute("data-agon-entered","");}catch(e){}})();`;
}
