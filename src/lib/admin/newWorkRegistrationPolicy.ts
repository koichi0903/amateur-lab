export const NEW_REGISTER_EMPTY_RESULT_RETRY_MS = 1_500;
const MAX_NEW_REGISTER_MISS_RATIO = 0.001;

export function toleratedNewRegisterMisses(productCount: number) {
  return Math.max(1, Math.floor(productCount * MAX_NEW_REGISTER_MISS_RATIO));
}

export function exceedsNewRegisterMissLimit(productCount: number, warningCount: number) {
  return warningCount > toleratedNewRegisterMisses(productCount);
}

export function newRegisterWarningMessage(count: number) {
  return count > 0
    ? `作品 ${count} 件を今回スキップしました。次回の新作更新で再試行します。`
    : undefined;
}

export async function retryEmptyResultOnce<T>(
  load: () => Promise<T | null>,
  onRetry: () => void = () => {},
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T | null> {
  const result = await load();
  if (result !== null) return result;

  onRetry();
  await wait(NEW_REGISTER_EMPTY_RESULT_RETRY_MS);
  return load();
}
