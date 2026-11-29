import type { Metadata } from "next";
import PushTestClient from "./PushTestClient";

export const metadata: Metadata = {
  title: "プッシュ通知テスト | 発掘LAB",
  robots: { index: false, follow: false, nocache: true },
};

export default function PushTestPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10">
      <h1 className="text-2xl font-bold">プッシュ通知の実機テスト</h1>
      <p className="mt-3 text-sm leading-6 text-gray-700">
        このページで作る専用購読だけに、管理者がテスト通知を1回送ります。通常の価格通知購読・価格データ・保存済み購読一覧は使いません。
      </p>
      <PushTestClient />
    </main>
  );
}
