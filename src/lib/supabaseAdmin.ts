import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_FETCH_ATTEMPTS = 6;
const RETRYABLE_CONNECT_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EAI_NONAME",
  "EHOSTUNREACH",
  "ENETUNREACH",
]);

function getErrorCode(error: unknown): string | undefined {
  let current = error;

  for (let depth = 0; depth < 4; depth++) {
    if (typeof current !== "object" || current === null) return undefined;

    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string" && candidate.code.trim()) {
      return candidate.code.trim().toUpperCase();
    }
    current = candidate.cause;
  }

  return undefined;
}

const fetchWithConnectRetry: typeof fetch = async (input, init) => {
  for (let attempt = 1; attempt <= SUPABASE_FETCH_ATTEMPTS; attempt++) {
    try {
      const requestInput = input instanceof Request ? input.clone() : input;
      return await fetch(requestInput, init);
    } catch (error) {
      const errorCode = getErrorCode(error);
      const shouldRetry =
        errorCode !== undefined &&
        RETRYABLE_CONNECT_CODES.has(errorCode) &&
        attempt < SUPABASE_FETCH_ATTEMPTS;

      if (!shouldRetry) throw error;

      const delayMs = 1_000 * 2 ** (attempt - 1);
      console.warn(
        `[supabase] transient connection error ${errorCode}; retrying in ${delayMs}ms (${attempt}/${SUPABASE_FETCH_ATTEMPTS - 1})`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw new Error("Supabase request exhausted all connection attempts");
};

let client: SupabaseClient | undefined;

function getSupabaseAdminClient() {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Server database access requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: fetchWithConnectRetry,
    },
  });
  return client;
}

// Defer env validation until runtime use so importing a route during build is
// side-effect free and cannot initiate database access.
export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const supabaseClient = getSupabaseAdminClient();
    const value = Reflect.get(supabaseClient, property, supabaseClient);
    return typeof value === "function" ? value.bind(supabaseClient) : value;
  },
});
