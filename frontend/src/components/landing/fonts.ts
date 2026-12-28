import localFont from "next/font/local";

/// The heavy cut of Geist for the campaign headings on /welcome. The Geist file the rest of the
/// site uses stops at Black, one step lighter.
export const campaign = localFont({
  src: "../../../node_modules/geist/dist/fonts/geist-sans/Geist-UltraBlack.woff2",
  variable: "--font-campaign",
  weight: "900",
  display: "swap",
});
