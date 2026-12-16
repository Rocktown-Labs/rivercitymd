import * as React from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { Text } from "@/components/ui/text";

/** Smooth area chart of monthly revenue, with the current month marked. */
export function RevenueChart({
  data,
  color,
  height = 92,
}: {
  data: Array<{ month: string; revenue: number }>;
  color: string;
  height?: number;
}) {
  const [width, setWidth] = React.useState(0);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const pad = 6;
  const points = data.map((d, i) => ({
    x: data.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (data.length - 1),
    y: pad + (1 - d.revenue / max) * (height - pad * 2),
  }));

  // Catmull-Rom → cubic Bézier for a gentle curve through every month.
  let line = "";
  points.forEach((p, i) => {
    if (i === 0) {
      line = `M ${p.x} ${p.y}`;
      return;
    }
    const p0 = points[i - 2] ?? points[i - 1];
    const p1 = points[i - 1];
    const p3 = points[i + 1] ?? p;
    const c1x = p1.x + (p.x - p0.x) / 6;
    const c1y = p1.y + (p.y - p0.y) / 6;
    const c2x = p.x - (p3.x - p1.x) / 6;
    const c2y = p.y - (p3.y - p1.y) / 6;
    line += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p.x} ${p.y}`;
  });
  const last = points[points.length - 1];
  const area = last ? `${line} L ${last.x} ${height} L ${points[0].x} ${height} Z` : "";

  return (
    <View className="gap-1.5">
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && points.length ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.28} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#fill)" />
            <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round" />
            <Circle cx={last.x} cy={last.y} r={7} fill={color} opacity={0.2} />
            <Circle cx={last.x} cy={last.y} r={4} fill={color} />
          </Svg>
        ) : null}
      </View>
      <View className="flex-row justify-between">
        {data.map((d, i) => (
          <Text
            key={d.month}
            className={
              i === data.length - 1
                ? "text-[11px] font-semibold text-foreground"
                : "text-[11px] text-muted-foreground"
            }
          >
            {d.month}
          </Text>
        ))}
      </View>
    </View>
  );
}
