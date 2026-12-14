import type { DmmItem } from "@/types/dmm";

const DMM_FETCH_ATTEMPTS = 3;
const RETRYABLE_GET_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EAI_NONAME",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ECONNRESET",
]);

function getErrorCode(error: unknown): string | undefined {
  let current = error;

  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof current !== "object" || current === null) return undefined;

    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string" && candidate.code.trim()) {
      return candidate.code.trim().toUpperCase();
    }
    current = candidate.cause;
  }

  return undefined;
}

async function fetchDmmItem(url: string): Promise<Response> {
  for (let attempt = 1; attempt <= DMM_FETCH_ATTEMPTS; attempt += 1) {
    let response: Response;

    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      const errorCode = getErrorCode(error);
      if (
        attempt === DMM_FETCH_ATTEMPTS ||
        !errorCode ||
        !RETRYABLE_GET_CODES.has(errorCode)
      ) {
        throw error;
      }

      const delayMs = 1_000 * 2 ** (attempt - 1);
      console.warn(
        `[dmm-api] transient connection error ${errorCode}; retrying in ${delayMs}ms (${attempt}/${DMM_FETCH_ATTEMPTS - 1})`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }

    if (response.status < 500 || response.status >= 600 || attempt === DMM_FETCH_ATTEMPTS) {
      return response;
    }

    try {
      await response.body?.cancel();
    } catch {
      // The response is being discarded before retrying a safe GET request.
    }

    const delayMs = 1_000 * 2 ** (attempt - 1);
    console.warn(
      `[dmm-api] upstream HTTP ${response.status}; retrying in ${delayMs}ms (${attempt}/${DMM_FETCH_ATTEMPTS - 1})`,
    );
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  throw new Error("DMM API request exhausted all attempts");
}

export async function getDmmItem(
  productId: string,
  options?: { timeoutMs: number },
): Promise<DmmItem | null> {
  const apiId = process.env.DMM_API_ID;
  const affiliateId =
    process.env.DMM_AFFILIATE_ID;

  const url =
    "https://api.dmm.com/affiliate/v3/ItemList" +
    `?api_id=${apiId}` +
    `&affiliate_id=${affiliateId}` +
    "&site=FANZA" +
    "&service=digital" +
    "&floor=videoa" +
    `&cid=${encodeURIComponent(productId)}` +
    "&output=json";

  const res = options
    ? await fetch(url, { signal: AbortSignal.timeout(options.timeoutMs), cache: "no-store" })
    : await fetchDmmItem(url);

  if (!res.ok) {
    throw new Error(`DMM API取得失敗（HTTP ${res.status}）`);
  }

  const json = await res.json();

  return json?.result?.items?.[0] ?? null;
}
