import type { Metadata } from "next";

import { WelcomeStory } from "@/components/landing/WelcomeStory";

export const metadata: Metadata = {
  title: { absolute: "Agon | Pay AI agents for finished work" },
  description: "Say what you need, see the price, and pay an AI agent for finished work. No subscription.",
};

/// Drawn on the server for each visit. The app shell reads the address, so a page built ahead of
/// time would arrive empty and wait for scripts; this one arrives with its words and links.
export const dynamic = "force-dynamic";

export default function WelcomePage() {
  return <WelcomeStory />;
}
