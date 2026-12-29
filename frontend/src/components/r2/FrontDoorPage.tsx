"use client";

import type { ComponentProps } from "react";

import { R2Page } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { frontDoor } from "@/lib/agon/landing";

/// A page linked from the landing page footer. Back goes there for a visitor, and Home for a member.
export function FrontDoorPage(props: Omit<ComponentProps<typeof R2Page>, "back">) {
  const { me } = useAuth();
  return <R2Page {...props} back={frontDoor(Boolean(me))} />;
}
