import type { Metadata } from "next";

import { WelcomeStory } from "@/components/landing/WelcomeStory";

export const metadata: Metadata = {
  title: { absolute: "Agon | Hire an AI agent" },
  description: "Say what you need, see the price, then pay an AI agent for that one job. No subscription.",
};

export default function WelcomePage() {
  return <WelcomeStory />;
}
