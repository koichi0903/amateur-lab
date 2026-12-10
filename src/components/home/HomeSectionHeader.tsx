import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function HomeSectionHeader({
  eyebrow,
  title,
  href,
  moreLabel = "もっと見る",
  nowrapSuffix,
  hideMoreOnMobile = false,
}: {
  eyebrow: string;
  title: string;
  href?: string;
  moreLabel?: string;
  nowrapSuffix?: string;
  hideMoreOnMobile?: boolean;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-black tracking-[.12em] text-pink-700">{eyebrow}</p>
        <h2 className="mt-2 text-[clamp(20px,5.33vw,28px)] font-black leading-tight text-balance text-slate-950 sm:text-[28px]">{nowrapSuffix && title.endsWith(nowrapSuffix) ? <>{title.slice(0, -nowrapSuffix.length)}<span className="whitespace-nowrap">{nowrapSuffix}</span></> : title}</h2>
      </div>
      {href && <Link href={href} className={`${hideMoreOnMobile ? "hidden md:flex" : "flex"} shrink-0 items-center gap-1 text-base font-black text-pink-700 hover:underline`}>
        {moreLabel}<ArrowRight size={16} />
      </Link>}
    </div>
  );
}
