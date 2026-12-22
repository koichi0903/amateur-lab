import { parseDatabaseDate } from "@/lib/dateTime";

export type MiniPriceChartPoint = {
  price: number;
  changedAt: string;
  priceKind?: "regular" | "sale" | null;
  isCurrent?: boolean;
};

export type PositionedMiniPricePoint = MiniPriceChartPoint & {
  x: number;
  y: number;
  movement: "down" | "up" | "same";
};

export type MiniPriceChartGeometry = {
  points: PositionedMiniPricePoint[];
  stepPath: string;
  areaPath: string;
  lowY: number;
  plotBottom: number;
  plotLeft: number;
  plotRight: number;
};

const finiteTime = (value: string) => {
  const time = parseDatabaseDate(value)?.getTime() ?? Number.NaN;
  return Number.isFinite(time) ? time : null;
};

export function buildMiniPriceChartGeometry(input: {
  points: MiniPriceChartPoint[];
  windowStartAt: string;
  windowEndAt: string;
  width: number;
  height: number;
  lowPrice?: number;
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}): MiniPriceChartGeometry {
  const top = input.top ?? 8;
  const right = input.right ?? 8;
  const bottom = input.bottom ?? 18;
  const left = input.left ?? 8;
  const plotRight = input.width - right;
  const plotBottom = input.height - bottom;
  const start = finiteTime(input.windowStartAt) ?? 0;
  const parsedEnd = finiteTime(input.windowEndAt) ?? start + 1;
  const end = Math.max(start + 1, parsedEnd);

  const sorted = input.points
    .map((point) => ({ point, time: finiteTime(point.changedAt) }))
    .filter(
      (entry): entry is { point: MiniPriceChartPoint; time: number } =>
        entry.time !== null && entry.time <= end && Number.isFinite(entry.point.price) && entry.point.price > 0,
    )
    .sort((a, b) => a.time - b.time);

  const prices = sorted.map(({ point }) => point.price);
  const minimum = prices.length ? Math.min(...prices) : 0;
  const maximum = prices.length ? Math.max(...prices) : minimum + 1;
  // Keep zero as the lower reference. A minimum-only scale pins every current
  // record low to the chart edge and makes a positive sale price look like ¥0.
  const yMinimum = 0;
  const yMaximum = maximum + Math.max(1, maximum * 0.12);
  const yRange = Math.max(1, yMaximum - yMinimum);

  const points: PositionedMiniPricePoint[] = sorted.map(({ point, time }, index) => {
    const previous = sorted[index - 1]?.point.price;
    const movement =
      previous == null || previous === point.price
        ? "same"
        : point.price < previous
          ? "down"
          : "up";
    const x = left + ((Math.min(end, Math.max(start, time)) - start) / (end - start)) * (plotRight - left);
    const y = top + ((yMaximum - point.price) / yRange) * (plotBottom - top);
    return { ...point, x, y, movement };
  });

  const stepPath = points.length
    ? points.slice(1).reduce(
        (path, point) => `${path} H ${point.x.toFixed(2)} V ${point.y.toFixed(2)}`,
        `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`,
      )
    : "";
  const areaPath = stepPath
    ? `${stepPath} L ${points.at(-1)!.x.toFixed(2)} ${plotBottom.toFixed(2)} L ${points[0].x.toFixed(2)} ${plotBottom.toFixed(2)} Z`
    : "";
  const lowReference = input.lowPrice != null && input.lowPrice >= minimum && input.lowPrice <= maximum
    ? input.lowPrice : minimum;
  const lowY = top + ((yMaximum - lowReference) / yRange) * (plotBottom - top);

  return { points, stepPath, areaPath, lowY, plotBottom, plotLeft: left, plotRight };
}
