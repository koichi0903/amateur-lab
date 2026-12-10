import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function HomeSectionHeader({
  eyebrow,
  title,
  href,
  moreLabel = "もっと見る",
}: {
  eyebrow: string;
  title: string;
  href: string;
  moreLabel?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-black tracking-[.12em] text-pink-700">{eyebrow}</p>
        <h2 className="mt-2 text-[28px] font-black leading-tight text-slate-950">{title}</h2>
      </div>
      <Link href={href} className="flex shrink-0 items-center gap-1 text-base font-black text-pink-700 hover:underline">
        {moreLabel}<ArrowRight size={16} />
      </Link>
    </div>
  );
}
