"use client";

import Link from "next/link";
import FanzaTvTrialAffiliateCta from "@/app/components/FanzaTvTrialAffiliateCta";

export default function BuyerFirstPurchaseNote() {
  return (
    <aside className="mt-3 rounded-lg border border-pink-100 bg-pink-50 px-3 py-3 text-xs leading-5 text-slate-700">
      <p>初めての方は500円OFFクーポンが使える場合があります。対象作品・利用条件・配布状況はFANZA公式ページでご確認ください。</p>
      <Link href="/guide/first-purchase" className="mt-1 inline-flex min-h-8 items-center font-bold text-pink-700 underline underline-offset-2 hover:text-pink-600">初めての方向け買い方ガイド</Link>
      <FanzaTvTrialAffiliateCta />
    </aside>
  );
}
