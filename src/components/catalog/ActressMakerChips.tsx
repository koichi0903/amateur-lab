"use client";

import Link from "next/link";
import { useState } from "react";

type Hub = { maker: string; count: number; href: string };

function Chip({ maker, count, href }: Hub) {
  return <li><Link href={href} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 transition hover:border-pink-300 hover:text-pink-700"><span>{maker}</span><span className="text-xs text-slate-500">{count}作品</span></Link></li>;
}

export default function ActressMakerChips({ hubs }: { hubs: Hub[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? hubs : hubs.slice(0, 8);
  return <>
    <ul className="flex flex-wrap gap-2 md:hidden">{visible.map((hub) => <Chip key={hub.maker} {...hub} />)}</ul>
    {!expanded && hubs.length > 8 && <button type="button" className="mt-3 min-h-10 rounded-full border border-slate-300 px-4 text-sm font-black text-slate-700 md:hidden" onClick={() => setExpanded(true)}>メーカーをすべて見る（{hubs.length}）</button>}
    <ul className="hidden flex-wrap gap-2 md:flex">{hubs.map((hub) => <Chip key={hub.maker} {...hub} />)}</ul>
  </>;
}
