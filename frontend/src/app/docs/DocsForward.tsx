"use client";

import { useEffect } from "react";

import { useAuth } from "@/hooks/useAuth";
import { R2Page } from "@/components/r2/ui";
import { docsForward } from "@/lib/agon/docs-content";
import { frontDoor } from "@/lib/agon/landing";
import type { ComponentProps } from "react";

/// Technical parts used to sit on /docs. The part named in the address never reaches the server,
/// so an old link is sent on from here.
export function DocsForward() {
  useEffect(() => {
    // On /docs an old technical link moves to the developer guide. Otherwise show the part that was
    // asked for: the page is drawn after sign-in is read, too late for the browser to scroll to it.
    const go = () => {
      const { pathname, hash } = window.location;
      const to = pathname === "/docs" ? docsForward(hash) : null;
      if (to) window.location.replace(to);
      else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  return null;
}

/// Back goes to Account for a person who is signed in, and to the landing page for a visitor.
export function GuidePage(props: Omit<ComponentProps<typeof R2Page>, "back">) {
  const { me } = useAuth();
  return <R2Page {...props} back={me ? { href: "/account#help", label: "Back to Help and support" } : frontDoor(false)} />;
}
