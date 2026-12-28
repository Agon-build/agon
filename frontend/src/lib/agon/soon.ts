import { LANDING } from "./landing.ts";

export type SoonService = (typeof LANDING.soon.services)[number];

/// The words that point to each service that is not open yet, beyond its own name.
const WORDS: Record<SoonService["title"], RegExp> = {
  "Tender check": /\btenders?\b/i,
  "Website safety check": /\b(web ?sites?|site) (safety|security)\b/i,
  "Supplier check": /\b(supplier|vendor) (check|verification)\b|\b(check|verify|vet)\b.{0,24}\b(supplier|vendor)s?\b/i,
  "Books catch-up": /\bbook-?keeping\b|\bbooks catch.?up\b|\bcatch up\b.{0,20}\bbooks\b/i,
};

/// The services someone is looking for that are not open yet. A search box also matches the start of
/// a name ("tend"); a full request must name the service.
export function soonFor(text: string, how: "search" | "request"): SoonService[] {
  const said = text.trim().toLowerCase();
  if (said.length < 3) return [];
  return LANDING.soon.services.filter((s) => WORDS[s.title].test(said) || said.includes(s.title.toLowerCase()) || (how === "search" && s.title.toLowerCase().startsWith(said)));
}
