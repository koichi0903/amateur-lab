export const NEW_REGISTER_EMPTY_RESULT_RETRY_MS = 1_500;
const MAX_NEW_REGISTER_MISS_RATIO = 0.001;

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function retryEmptyResultOnce<T>(
  load: () => Promise<T | null>,
  onRetry: () => void = () => {},
  wait: (ms: number) => Promise<void> = delay,
): Promise<T | null> {
  const result = await load();
  if (result !== null) return result;

  onRetry();
  await wait(NEW_REGISTER_EMPTY_RESULT_RETRY_MS);
  return load();
}

export function toleratedNewRegisterMisses(productCount: number) {
  return Math.max(1, Math.floor(productCount * MAX_NEW_REGISTER_MISS_RATIO));
}

export function exceedsNewRegisterMissLimit(productCount: number, warningCount: number) {
  return warningCount > toleratedNewRegisterMisses(productCount);
}

export function newRegisterWarningMessage(count: number) {
  return count > 0
    ? `DMM APIで情報を確認できなかった新作${count}件は、次回の定期更新で再試行します。`
    : undefined;
}

