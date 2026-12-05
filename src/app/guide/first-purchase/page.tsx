import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Header from "@/components/layout/Header";
import FanzaTvTrialAffiliateCta from "@/app/components/FanzaTvTrialAffiliateCta";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "FANZAのはじめ方・買い方ガイド | 発掘LAB",
  description: "FANZAのアカウント登録、初回クーポン、プランの選び方、価格履歴から買い時を見る方法をまとめたガイドです。",
  canonical: "/guide/first-purchase",
});

const couponNote = "初めての方は500円OFFクーポンが使える場合があります。対象作品・利用条件・配布状況はFANZA公式ページでご確認ください。";

function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"><h2 className="text-lg font-black text-slate-950">{title}</h2><div className="mt-3 space-y-3 text-sm leading-7 text-slate-700">{children}</div></section>;
}

export default function FirstPurchaseGuidePage() {
  return <><Header /><main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-950 sm:px-6 sm:py-10">
    <article className="mx-auto max-w-[760px]">
      <nav aria-label="パンくず" className="text-xs font-bold text-slate-500"><Link href="/" className="hover:text-pink-600">ホーム</Link><span className="mx-2">/</span><Link href="/guides" className="hover:text-pink-600">ガイド</Link><span className="mx-2">/</span><span>買い方</span></nav>
      <header className="mt-5 rounded-xl border border-pink-100 bg-white p-5 sm:p-7"><span className="rounded bg-pink-50 px-2 py-1 text-[10px] font-black tracking-wider text-pink-700">FANZA入門</span><h1 className="mt-3 text-2xl font-black leading-tight sm:text-3xl">FANZAのはじめ方・買い方ガイド</h1><p className="mt-4 text-sm leading-7 text-slate-700">FANZAで初めて買う人向けに、アカウント登録から購入、プランの選び方、価格履歴を使った買い時の見方までをまとめました。</p></header>
      <div className="mt-5 space-y-4">
        <GuideSection title="アカウント登録（無料）"><p>DMMアカウントの登録画面でメールアドレスなどを登録し、案内に沿って年齢確認を行います。登録に必要な情報や確認方法は、手続き時に表示されるFANZA・DMM公式の案内をご確認ください。</p></GuideSection>
        <GuideSection title="初回クーポン"><p>{couponNote}</p><a href="https://guidance.payment.dmm.co.jp/common/coupon/index.html" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center font-bold text-pink-700 underline underline-offset-2">クーポンの獲得・利用方法を公式で確認</a></GuideSection>
        <GuideSection title="プランの選び方"><p>ストリーミング［7日間］は比較的安く利用できる一方、視聴できる期間が限られます。ダウンロード＋ストリーミング［無期限］は価格が高めですが、期限付きプランとは利用条件が異なります。作品の取り扱い終了などの例外もあるため、購入時に公式の商品説明を確認してください。</p><p>発掘LABでは、作品ごとにプラン別の価格履歴を表示しています。別のプラン同士の価格は混ぜず、希望する画質と視聴期間に合う系列を選んで比べてください。</p></GuideSection>
        <GuideSection title="買い時の見方"><p>作品ページの「記録上の最安値」表示と価格推移を見て、選択中のプランで現在価格が記録上のどの位置にあるかを確認できます。セール中は終了カウントダウンも確認し、終了時刻が近い場合はFANZA公式の商品ページで条件を見直してください。</p><p>大型セールは年3回（GW・夏・年末）を目安に、週次のレーベルセールも実施されます。開催内容や時期は毎回異なるため、現在のセール情報を確認してください。</p></GuideSection>
        <GuideSection title="FANZA TV無料お試し"><p>見放題を試したい方は、FANZA TVの対象作品と、DMMプレミアム無料体験の適用条件を公式ページでご確認ください。対象作品・登録方法・支払方法などによって条件が異なる場合があります。</p><a href="https://premium.dmm.com/about/" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center font-bold text-pink-700 underline underline-offset-2">無料体験の対象と条件を公式で確認</a><FanzaTvTrialAffiliateCta /></GuideSection>
      </div>
      <p className="mt-5 rounded-lg bg-slate-100 p-4 text-xs leading-6 text-slate-600">価格は発掘LABが記録した内容に基づいて表示しています。購入時点の価格・対象プラン・利用条件は、FANZA公式ページでご確認ください。</p>
    </article>
  </main></>;
}
