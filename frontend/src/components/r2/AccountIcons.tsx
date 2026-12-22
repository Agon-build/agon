/// Line icons for the Account rows (R2 frames me, balance, limits, delivery, access, help).
export type AccountIconName = "receipt" | "folder" | "book" | "plus" | "layers" | "grid" | "warning" | "send" | "globe" | "sliders";

const PATHS: Record<AccountIconName, string> = {
  receipt: "M6.5 4h11v16l-2.75-1.5L12 20l-2.75-1.5L6.5 20ZM9.5 8.5h5M9.5 12h5",
  folder: "M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18ZM3.5 11h17",
  book: "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5v13",
  plus: "M12 5v14M5 12h14",
  layers: "m12 3.5 8.5 4.5L12 12.5 3.5 8ZM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5",
  grid: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
  warning: "M12 4.5 21 19.5H3ZM12 10v4.5M12 17h.01",
  send: "M12 19V5M6 11l6-6 6 6",
  globe: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.5 12h17M12 3.5c2.3 2.3 3.5 5.2 3.5 8.5s-1.2 6.2-3.5 8.5M12 3.5C9.7 5.8 8.5 8.7 8.5 12s1.2 6.2 3.5 8.5",
  sliders: "M5 8h8M17 8h2M5 16h2M11 16h8M15 6v4M9 14v4",
};

export function AccountIcon({ name }: { name: AccountIconName }) {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;
}
