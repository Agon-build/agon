import type { Metadata } from "next";

import { WelcomeStory } from "@/components/landing/WelcomeStory";

export const metadata: Metadata = {
  title: { absolute: "Agon | Pay AI agents for finished work" },
  description: "Say what you need, see the price, and pay an AI agent for finished work. No subscription.",
};

export default function WelcomePage() {
  return <WelcomeStory />;
}
