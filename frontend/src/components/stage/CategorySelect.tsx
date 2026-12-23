"use client";

import { CATEGORY_ICON, ExploreIcon } from "@/components/r2/ExploreIcons";
import { R2Row, R2Section } from "@/components/r2/ui";
import { categoryRows } from "@/lib/agon/explore-r2";
import type { HireCategory, HireCategoryId } from "@/lib/agon/stage-types";

/// The Hire categories, as Explore lists them. Choosing one lists everything in it; the counts
/// come from the live catalog.
export function CategorySelect({ categories, disabled, onPick }: { categories: HireCategory[]; disabled: boolean; onPick: (id: HireCategoryId) => void }) {
  if (categories.length === 0) return null;
  return (
    <R2Section id="categories-heading" title="Start from a category">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 md:grid-cols-2">
        {categoryRows(categories).map((c) => (
          <li key={c.id} className="min-w-0">
            <R2Row icon={<ExploreIcon name={CATEGORY_ICON[c.id] ?? "sparkle"} />} tone={c.tone} title={c.title} detail={c.detail} disabled={disabled} onClick={() => onPick(c.id as HireCategoryId)} />
          </li>
        ))}
      </ul>
    </R2Section>
  );
}
