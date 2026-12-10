"use client";

import type { ReactNode } from "react";
import { useHomeCatalogFilter } from "@/components/home/HomeCatalogFilter";

export default function TabConditionalSection({ hideOnAmateur = false, children }: { hideOnAmateur?: boolean; children: ReactNode }) {
  const { filter } = useHomeCatalogFilter();
  if (hideOnAmateur && filter === "amateur") return null;
  return <>{children}</>;
}
