"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

export type HomeCatalogFilter = "all" | "fanza" | "amateur";

const HomeCatalogFilterContext = createContext<{
  filter: HomeCatalogFilter;
  setFilter: (filter: HomeCatalogFilter) => void;
} | null>(null);

export function HomeCatalogFilterProvider({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState<HomeCatalogFilter>("all");
  return (
    <HomeCatalogFilterContext.Provider value={{ filter, setFilter }}>
      {children}
    </HomeCatalogFilterContext.Provider>
  );
}

export function useHomeCatalogFilter() {
  const context = useContext(HomeCatalogFilterContext);
  if (!context) throw new Error("HomeCatalogFilterProviderが必要です。");
  return context;
}

export function HomeWorkTabs() {
  const { filter, setFilter } = useHomeCatalogFilter();
  const tabs: Array<{ id: HomeCatalogFilter; label: string }> = [
    { id: "all", label: "すべて" },
    { id: "fanza", label: "FANZA作品" },
    { id: "amateur", label: "素人作品" },
  ];
  return (
    <div role="tablist" aria-label="作品表示" className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={filter === tab.id}
          onClick={() => setFilter(tab.id)}
          className={`rounded-lg px-4 py-2 text-sm font-black transition ${filter === tab.id ? "bg-white text-pink-700 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
