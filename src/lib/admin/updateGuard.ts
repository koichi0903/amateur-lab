export function blockVercelAdminUpdate(options: { allowActressProfileGrid?: boolean } = {}) {
  const explicitlyEnabled = process.env.ENABLE_VERCEL_ADMIN_UPDATES === "true"
    || (options.allowActressProfileGrid === true && process.env.ENABLE_VERCEL_ACTRESS_PROFILE_GRID === "true");
  if (process.env.VERCEL && !explicitlyEnabled) {
    return Response.json(
      {
        success: false,
        skipped: true,
        message:
          "Vercel上の重い更新処理は停止中です。ローカル更新を使うか、ENABLE_VERCEL_ADMIN_UPDATES=true を明示してください。",
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  return null;
}
