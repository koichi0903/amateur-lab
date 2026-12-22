export const MYFANS_REPEATED_IMAGE_THRESHOLD = 3;

export function shouldUseMyfansTitleList(imageUrls: readonly (string | undefined)[]) {
  const occurrences = new Map<string, number>();
  for (const imageUrl of imageUrls) {
    if (!imageUrl) continue;
    const count = (occurrences.get(imageUrl) ?? 0) + 1;
    if (count >= MYFANS_REPEATED_IMAGE_THRESHOLD) return true;
    occurrences.set(imageUrl, count);
  }
  return false;
}

export function isPaidMyfansPrice(price: number) {
  return Number.isSafeInteger(price) && price > 0;
}
