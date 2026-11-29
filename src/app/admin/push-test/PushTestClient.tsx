"use client";

import { useState } from "react";

type BrowserSubscription = PushSubscription & { toJSON(): PushSubscriptionJSON };

function decodeVapidKey(encoded: string): ArrayBuffer {
  const padding = "=".repeat((4 - (encoded.length % 4)) % 4);
  const base64 = (encoded + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes.buffer as ArrayBuffer;
}

function browserLabel() {
  const agent = navigator.userAgent;
  const browser = /Edg\//.test(agent) ? "Edge" : /Chrome\//.test(agent) ? "Chrome" : /Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : "判別できないブラウザー";
  const device = /Windows/.test(agent) ? "Windows" : /Macintosh|Mac OS X/.test(agent) ? "macOS" : /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iOS" : "判別できない端末";
  return device + " / " + browser;
}

export default function PushTestClient() {
  const [subscription, setSubscription] = useState<PushSubscriptionJSON | null>(null);
  const [status, setStatus] = useState("まず、このブラウザー専用のテスト購読を登録してください。");
  const [working, setWorking] = useState(false);
  const [sendAttempted, setSendAttempted] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);

  async function registerTestSubscription() {
    setWorking(true);
    setStatus("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("このブラウザーはWeb Pushに対応していません。");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("通知が許可されませんでした。ブラウザーの通知設定を確認してください。");

      const keyResponse = await fetch("/api/push/subscribe", { cache: "no-store" });
      const keyResult = await keyResponse.json() as { publicKey?: string; error?: string };
      if (!keyResponse.ok || !keyResult.publicKey) throw new Error(keyResult.error ?? "公開鍵を取得できませんでした。");

      const testRegistration = await navigator.serviceWorker.register("/push-test-sw.js", { scope: "/push-test/" });
      if (!testRegistration.active) {
        const installing = testRegistration.installing ?? testRegistration.waiting;
        if (!installing) throw new Error("テスト専用Service Workerを起動できませんでした。");
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error("テスト専用Service Workerの起動がタイムアウトしました。")), 10000);
          installing.addEventListener("statechange", () => {
            if (installing.state === "activated") {
              window.clearTimeout(timeout);
              resolve();
            } else if (installing.state === "redundant") {
              window.clearTimeout(timeout);
              reject(new Error("テスト専用Service Workerの登録に失敗しました。"));
            }
          });
        });
      }

      // This scope is reserved for this test UI; never query or modify the normal /push-sw.js subscription.
      const oldTestSubscription = await testRegistration.pushManager.getSubscription();
      if (oldTestSubscription) await oldTestSubscription.unsubscribe();

      const newSubscription = await testRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(keyResult.publicKey),
      }) as BrowserSubscription;
      const json = newSubscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error("テスト購読情報を読み取れませんでした。");
      setSubscription(json);
      setSendAttempted(false);
      setSentAt(null);
      setStatus("テスト購読を登録しました。通常の通知購読とは別枠です。登録したと連絡してください。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "テスト購読を登録できませんでした。");
    } finally {
      setWorking(false);
    }
  }

  async function sendOnce() {
    if (!subscription || sendAttempted || working) return;
    setSendAttempted(true);
    setWorking(true);
    setStatus("送信しています。完了したら、この端末の通知欄を確認してください。");
    const time = new Date();
    setSentAt(time.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) + " JST");
    try {
      const response = await fetch("/api/admin/push-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription }),
        cache: "no-store",
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? "送信に失敗しました。");
      setStatus("送信要求は受理されました。通知欄に「発掘LAB 通知テスト」が表示されたか確認してください。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "送信に失敗しました。再送せず、結果を報告してください。");
    } finally {
      setWorking(false);
    }
  }

  async function removeTestSubscription() {
    setWorking(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/push-test/");
      const testSubscription = await registration?.pushManager.getSubscription();
      if (testSubscription) await testSubscription.unsubscribe();
      await registration?.unregister();
      setSubscription(null);
      setStatus("テスト専用購読を解除しました。通常の通知購読は変更していません。");
    } catch {
      setStatus("テスト専用購読の解除に失敗しました。通常の通知購読には触れていません。");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-gray-300 bg-white p-5">
      <p className="text-sm"><strong>この端末：</strong>{typeof navigator === "undefined" ? "" : browserLabel()}</p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6">
        <li>「テスト購読を登録」を押し、ブラウザーが尋ねたら通知を許可します。</li>
        <li>登録完了後、この画面を閉じずに「登録した」と連絡してください。</li>
        <li>こちらから1回だけ送信した後、通知欄に表示されたか確認してください。</li>
      </ol>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={registerTestSubscription} disabled={working || sendAttempted} className="rounded-lg bg-pink-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
          テスト購読を登録
        </button>
        <button type="button" onClick={sendOnce} disabled={working || !subscription || sendAttempted} className="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
          テスト通知を1回送る
        </button>
        {subscription && <button type="button" onClick={removeTestSubscription} disabled={working} className="rounded-lg border border-gray-400 px-4 py-2 disabled:opacity-50">テスト購読を解除</button>}
      </div>
      <p role="status" aria-live="polite" className="mt-4 min-h-6 text-sm">{status}</p>
      {sentAt && <p className="mt-2 text-xs text-gray-600">送信操作時刻：{sentAt} ／ {typeof navigator === "undefined" ? "" : browserLabel()}</p>}
    </section>
  );
}
