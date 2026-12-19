import type { MyfansCreatorSnapshot } from "./myfansPublic";

export type MyfansPlanPriceRecord = {
  label: string;
  snapshotDate: string;
  note: string | null;
};

function formatCapturedPrice(value: string) {
  const match = value.match(/[¥￥]\s*([\d,]+)(?:\s*([〜~～])(?:\s*([\d,]+))?)?/);
  if (!match) return null;
  const lower = Number(match[1].replaceAll(",", ""));
  if (!Number.isSafeInteger(lower) || lower <= 0) return null;
  const upper = match[3] ? Number(match[3].replaceAll(",", "")) : null;
  if (upper !== null && (!Number.isSafeInteger(upper) || upper < lower)) return null;
  const range = upper === null ? (match[2] ? "〜" : "") : `〜¥${upper.toLocaleString("ja-JP")}`;
  const period = /\/\s*月/.test(value) ? "/月" : /\/\s*ヶ月/.test(value) ? "/ヶ月" : "";
  return `¥${lower.toLocaleString("ja-JP")}${range}${period}`;
}

export function myfansPlanPriceRecord(snapshot: MyfansCreatorSnapshot | undefined): MyfansPlanPriceRecord | null {
  if (!snapshot?.snapshot_date || !snapshot.plan_composition || typeof snapshot.plan_composition !== "object" || Array.isArray(snapshot.plan_composition)) return null;
  const composition = snapshot.plan_composition as Record<string, unknown>;
  const plans = Array.isArray(composition.plans)
    ? composition.plans.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item))
    : [];
  const paidPlans = plans.filter((plan) => {
    const price = typeof plan.displayed_price === "string" ? formatCapturedPrice(plan.displayed_price) : null;
    return price !== null;
  });
  const selectedPlan = paidPlans.find((plan) => /おすすめ/.test(String(plan.name ?? plan.display_text ?? ""))) ?? paidPlans[0];
  const capturedLabel = typeof selectedPlan?.displayed_price === "string" ? formatCapturedPrice(selectedPlan.displayed_price) : null;
  if (capturedLabel) {
    const note = /\/\s*月/.test(String(selectedPlan?.displayed_price)) ? null : "支払い周期は記録されていません";
    return { label: capturedLabel, snapshotDate: snapshot.snapshot_date, note };
  }

  if (typeof composition.monthly_price === "number" && Number.isSafeInteger(composition.monthly_price) && composition.monthly_price > 0) {
    const label = `¥${composition.monthly_price.toLocaleString("ja-JP")}/月`;
    const total = composition.bundle_total_price;
    const months = composition.bundle_months;
    const bundleMonthly = composition.bundle_monthly_price;
    if (typeof total === "number" && Number.isSafeInteger(total) && total > 0
      && typeof months === "number" && Number.isSafeInteger(months) && months > 0
      && typeof bundleMonthly === "number" && Number.isSafeInteger(bundleMonthly) && bundleMonthly > 0) {
      return {
        label: `${label}・${months}ヶ月一括 ¥${total.toLocaleString("ja-JP")}（¥${bundleMonthly.toLocaleString("ja-JP")}/月換算）`,
        snapshotDate: snapshot.snapshot_date,
        note: null,
      };
    }
    return { label, snapshotDate: snapshot.snapshot_date, note: null };
  }

  return null;
}
