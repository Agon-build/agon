/// Line icons for Explore and Hire rows, drawn on the 24 px grid the R2 frames use.
export type ExploreIconName = "search" | "model" | "photo" | "pen" | "arena" | "play" | "book" | "check" | "chart" | "news" | "code" | "briefcase" | "globe" | "sparkle" | "flag" | "receipt";

const PATHS: Record<ExploreIconName, string> = {
  search: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM16 16l4.5 4.5",
  model: "m12 3.5 8.5 4.5L12 12.5 3.5 8ZM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5",
  photo: "M4 5.5h16v13H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01",
  pen: "M15.5 4.5 19.5 8.5 9 19H5v-4ZM13.5 6.5l4 4",
  arena: "M8 4.5h8v4a4 4 0 0 1-8 0ZM8 6H4.5a3 3 0 0 0 3.5 3.5M16 6h3.5a3 3 0 0 1-3.5 3.5M12 12.5V16M8.5 19.5h7M10 16h4v3.5h-4z",
  play: "M7 4.5v15l12-7.5Z",
  book: "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5v13",
  check: "m5 12.5 4.5 4.5L19 7.5",
  chart: "M4.5 19.5h15M7 16V11M11.5 16V7M16 16v-5.5",
  news: "M5 5.5h11v13H6.5A1.5 1.5 0 0 1 5 17ZM16 9h3v8a1.5 1.5 0 0 1-3 0M8 9h5M8 12h5M8 15h3",
  code: "m9 8-4 4 4 4M15 8l4 4-4 4M13 6l-2 12",
  briefcase: "M4 8h16v10.5H4zM9 8V5.5h6V8M4 12.5h16",
  globe: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.5 12h17M12 3.5c2.3 2.3 3.5 5.2 3.5 8.5S14.3 18.2 12 20.5M12 3.5C9.7 5.8 8.5 8.7 8.5 12s1.2 6.2 3.5 8.5",
  sparkle: "M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2",
  receipt: "M6.5 3.5h11v17l-2.75-1.8L12 20.5l-2.75-1.8L6.5 20.5ZM9.5 8.5h5M9.5 12.5h5",
  flag: "M6 20.5v-16h11.5L15 8.75 17.5 13H6",
};

export function ExploreIcon({ name }: { name: ExploreIconName }) {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;
}

/// The icon each Hire category shows on Explore.
export const CATEGORY_ICON: Record<string, ExploreIconName> = {
  research: "globe", market_data: "chart", social: "news", creative: "pen", developer: "code", business: "briefcase", prediction: "sparkle",
};

/// The icon each listing category shows in the agent list and on the listing form.
export const LISTING_ICON: Record<string, ExploreIconName> = { "1": "globe", "2": "chart", "3": "search", "4": "sparkle", "5": "play", "6": "pen", "7": "code", "8": "check", "9": "briefcase" };
