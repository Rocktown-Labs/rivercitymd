import * as React from "react";
import { Platform, Pressable, View, useColorScheme } from "react-native";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { ChevronRight } from "lucide-react-native";

import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function useColors() {
  return THEME[useColorScheme() === "dark" ? "dark" : "light"];
}

/** SF Symbol on iOS; the lucide fallback everywhere else. */
export function Icon({
  sf,
  fallback,
  size = 17,
  color,
}: {
  sf: SFSymbol;
  fallback?: React.ReactElement;
  size?: number;
  color: string;
}) {
  if (Platform.OS !== "ios") return fallback ?? null;
  return (
    <SymbolView
      name={sf}
      size={size}
      tintColor={color}
      weight="medium"
      fallback={fallback}
      style={{ width: size, height: size }}
    />
  );
}

/** A titled group of rows, like Settings on iOS. */
export function Section({
  title,
  footer,
  action,
  children,
  className,
}: React.PropsWithChildren<{
  title?: string;
  footer?: string;
  action?: React.ReactNode;
  className?: string;
}>) {
  return (
    <View className={cn("gap-2", className)}>
      {title || action ? (
        <View className="flex-row items-end justify-between px-1">
          {title ? (
            <Text className="text-[13px] font-semibold uppercase tracking-[0.6px] text-muted-foreground">
              {title}
            </Text>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      <View className="overflow-hidden rounded-2xl bg-card">{children}</View>
      {footer ? (
        <Text className="px-1 text-[13px] leading-[18px] text-muted-foreground">{footer}</Text>
      ) : null}
    </View>
  );
}

/** Rounded icon tile used at the start of a row. */
export function IconTile({ sf, fallback, tint }: { sf: SFSymbol; fallback?: React.ReactElement; tint: string }) {
  return (
    <View
      className="h-[30px] w-[30px] items-center justify-center rounded-[8px]"
      style={{ backgroundColor: tint }}
    >
      <Icon sf={sf} fallback={fallback} size={16} color="#fff" />
    </View>
  );
}

export function Row({
  title,
  subtitle,
  value,
  leading,
  trailing,
  badge,
  onPress,
  destructive,
  chevron = Boolean(onPress),
  first,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  badge?: number;
  onPress?: () => void;
  destructive?: boolean;
  chevron?: boolean;
  /** Hide the hairline above the first row of a group. */
  first?: boolean;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const content = (
    <View className="flex-row items-center gap-3 px-4">
      {leading}
      <View
        className={cn(
          "min-h-[48px] flex-1 flex-row items-center gap-3 py-2.5",
          !first && "border-t border-border/70",
        )}
      >
        <View className="flex-1 gap-0.5">
          <Text
            className={cn(
              "text-[16px]",
              destructive ? "font-medium text-destructive" : "text-foreground",
            )}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text className="text-[13px] leading-[17px] text-muted-foreground" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text className="text-[15px] text-muted-foreground" numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {badge && badge > 0 ? (
          <View className="min-w-[22px] items-center rounded-full bg-destructive px-1.5 py-0.5">
            <Text className="text-[12px] font-semibold text-white">{badge > 99 ? "99+" : badge}</Text>
          </View>
        ) : null}
        {trailing}
        {chevron ? <ChevronRight size={17} color={colors.mutedForeground} /> : null}
      </View>
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      unstable_pressDelay={0}
      className="active:bg-secondary"
    >
      {content}
    </Pressable>
  );
}

/** Small at-a-glance number. Three fit side by side. */
export function Stat({
  label,
  value,
  detail,
  positive,
}: {
  label: string;
  value: string;
  detail?: string;
  positive?: boolean;
}) {
  return (
    <View className="flex-1 gap-1 rounded-2xl bg-card px-3.5 py-3">
      <Text className="text-[12px] font-medium text-muted-foreground" numberOfLines={1}>
        {label}
      </Text>
      <Text
        className="text-[22px] font-bold tracking-[-0.4px] text-foreground"
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {detail ? (
        <Text
          className={cn(
            "text-[11px] font-medium",
            positive === undefined
              ? "text-muted-foreground"
              : positive
                ? "text-emerald-600"
                : "text-destructive",
          )}
          numberOfLines={1}
        >
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
