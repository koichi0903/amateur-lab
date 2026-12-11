import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function HomeSectionHeader({
  eyebrow, title, href, actions, moreLabel = "もっと見る", nowrapSuffix, nowrapPhrase, hideMoreOnMobile = false,
}: {
  eyebrow: string;
  title: string;
  href?: string;
  actions?: Array<{ href: string; label: string }>;
  moreLabel?: string;
  nowrapSuffix?: string;
  nowrapPhrase?: string;
  hideMoreOnMobile?: boolean;
}) {
  const links = actions ?? (href ? [{ href, label: moreLabel }] : []);
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-black tracking-[.12em] text-pink-700">{eyebrow}</p>
        <h2 className="mt-2 text-[clamp(20px,5.33vw,28px)] font-black leading-tight text-balance text-slate-950 sm:text-[28px]">{nowrapPhrase && title.includes(nowrapPhrase) ? <>{title.slice(0, title.indexOf(nowrapPhrase))}<span className="whitespace-nowrap">{nowrapPhrase}</span>{title.slice(title.indexOf(nowrapPhrase) + nowrapPhrase.length)}</> : nowrapSuffix && title.endsWith(nowrapSuffix) ? <>{title.slice(0, -nowrapSuffix.length)}<span className="whitespace-nowrap">{nowrapSuffix}</span></> : title}</h2>
      </div>
      {links.length > 0 && <div className={`shrink-0 items-center gap-3 ${hideMoreOnMobile ? "hidden md:flex" : "flex"}`}>
        {links.map((link) => <Link key={link.href} href={link.href} className="flex items-center gap-1 text-base font-black text-pink-700 hover:underline">{link.label}<ArrowRight size={16} /></Link>)}
      </div>}
    </div>
  );
}
