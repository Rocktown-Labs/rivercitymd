import * as React from "react";
import { Platform, Pressable, View, useColorScheme } from "react-native";
import { SymbolView, type SFSymbol } from "expo-symbols";
import * as Haptics from "expo-haptics";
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
  action,
  onPress,
  destructive,
  chevron = Boolean(onPress) && !action,
  first,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  badge?: number;
  /** Accent text naming what a tap does, e.g. "Reschedule". */
  action?: string;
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
        {action ? (
          <Text className="text-[15px] font-medium" style={{ color: colors.accent }} numberOfLines={1}>
            {action}
          </Text>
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

/** A section that shows a one-line summary and opens on tap. */
export function CollapsibleSection({
  title,
  summary,
  defaultOpen = false,
  children,
}: React.PropsWithChildren<{ title: string; summary?: string; defaultOpen?: boolean }>) {
  const colors = useColors();
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <View className="overflow-hidden rounded-2xl bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}${summary ? `, ${summary}` : ""}`}
        onPress={() => setOpen((v) => !v)}
        unstable_pressDelay={0}
        className="min-h-[52px] flex-row items-center gap-3 px-4 py-3 active:bg-secondary"
      >
        <Text className="flex-1 text-[17px] font-semibold text-foreground">{title}</Text>
        {summary ? (
          <Text className="text-[15px] text-muted-foreground" numberOfLines={1}>
            {summary}
          </Text>
        ) : null}
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <ChevronRight size={17} color={colors.mutedForeground} />
        </View>
      </Pressable>
      {open ? <View className="border-t border-border/70">{children}</View> : null}
    </View>
  );
}

/** iOS-style segmented control. The selected pill's shadow is a style, not a class, so it can switch safely. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ key: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View className="flex-row rounded-[10px] bg-secondary p-[3px]">
      {options.map((s) => {
        const on = s.key === value;
        return (
          <Pressable
            key={s.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) void Haptics.selectionAsync();
              onChange(s.key);
            }}
            className={cn("flex-1 items-center rounded-[8px] py-1.5", on ? "bg-card" : "bg-transparent")}
            style={on ? SELECTED_SHADOW : undefined}
          >
            <Text className={cn("text-[13px]", on ? "font-semibold text-foreground" : "font-medium text-muted-foreground")}>
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const SELECTED_SHADOW = {
  shadowColor: "#000",
  shadowOpacity: 0.1,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
} as const;
