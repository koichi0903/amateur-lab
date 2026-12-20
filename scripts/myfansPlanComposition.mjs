export function extractLumpPaymentTerms(text) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  const totalMatch = value.match(/一括(?:払い)?(?:の)?(?:支払)?(?:総額|金額|料金)\s*[:：]?\s*[¥￥]\s*([\d,]+)/)
    ?? value.match(/[¥￥]\s*([\d,]+)\s*(?:の)?一括(?:払い)?(?:総額|金額|料金)/);
  const periodMatch = value.match(/一括(?:払い)?(?:の)?(?:期間)?\s*[:：]?\s*(\d+)\s*(?:ヶ月|か月|カ月)/)
    ?? value.match(/(\d+)\s*(?:ヶ月|か月|カ月)(?:分を|分の)?一括(?:で|払い)/);
  return {
    lump_payment_period_months: periodMatch ? Number(periodMatch[1]) : null,
    lump_payment_total_amount: totalMatch ? Number(totalMatch[1].replaceAll(",", "")) : null,
  };
}
