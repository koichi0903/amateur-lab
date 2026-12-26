"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

type GlobalErrorProps = {
  error: Error & { digest?: string };
};

export default function GlobalError({ error }: GlobalErrorProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ja">
      <body>
        <main className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4 py-16 font-sans text-slate-950">
          <section className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-12">
            <p className="text-xs font-black tracking-[0.2em] text-pink-600">発掘LAB</p>
            <h1 className="mt-3 text-2xl font-black sm:text-3xl">ページを表示できませんでした</h1>
            <p className="mt-4 text-sm leading-7 text-slate-600">一時的な問題が発生しました。再読み込みするか、トップページからもう一度お試しください。</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-black text-white transition hover:bg-pink-600">再読み込み</button>
              <a href="/" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-5 text-sm font-black text-slate-700 transition hover:border-pink-300 hover:text-pink-600">TOPへ戻る</a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
