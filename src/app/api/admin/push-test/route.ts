import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin/requestAuth";
import { sendPushNotification, type StoredPushSubscription } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TestSubscription = StoredPushSubscription;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" },
  });
}

function validSubscription(value: unknown): value is TestSubscription {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const keys = candidate.keys;
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) return false;
  const keyValues = keys as Record<string, unknown>;
  if (typeof candidate.endpoint !== "string" || candidate.endpoint.length > 2048) return false;
  try {
    const endpoint = new URL(candidate.endpoint);
    const supportedPushHost =
      endpoint.hostname === "fcm.googleapis.com" ||
      endpoint.hostname === "web.push.apple.com" ||
      endpoint.hostname.endsWith(".push.apple.com") ||
      endpoint.hostname.endsWith(".push.services.mozilla.com") ||
      endpoint.hostname.endsWith(".notify.windows.com");
    if (endpoint.protocol !== "https:" || endpoint.port && endpoint.port !== "443" || endpoint.username || endpoint.password || !supportedPushHost) return false;
  } catch {
    return false;
  }
  return (
    typeof keyValues.p256dh === "string" &&
    keyValues.p256dh.length >= 32 &&
    keyValues.p256dh.length <= 512 &&
    typeof keyValues.auth === "string" &&
    keyValues.auth.length >= 16 &&
    keyValues.auth.length <= 512
  );
}

export async function POST(request: NextRequest) {
  if (!(await isAdminRequest(request))) return json({ error: "管理画面の認証が必要です。" }, 401);

  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return json({ error: "同一サイトから実行してください。" }, 403);
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return json({ error: "同一サイトから実行してください。" }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "JSON形式で送信してください。" }, 415);
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8192) return json({ error: "リクエストが大きすぎます。" }, 413);

  const body = await request.json().catch(() => null) as { subscription?: unknown } | null;
  if (!body || !validSubscription(body.subscription)) return json({ error: "テスト購読情報が正しくありません。" }, 400);

  try {
    await sendPushNotification(body.subscription, {
      title: "発掘LAB 通知テスト",
      body: "この通知が見えたら、テスト用プッシュ通知を受信できています。",
      url: "/admin/push-test",
      tag: "hakkutsu-push-test",
    });
    return json({ ok: true });
  } catch (error) {
    console.error("[push-test] delivery failed", error);
    return json({ error: "テスト通知を送信できませんでした。購読状態と通知設定を確認してください。" }, 502);
  }
}
