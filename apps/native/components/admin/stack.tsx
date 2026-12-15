import { Stack, useSegments } from "expo-router";
import type { ComponentProps } from "react";
import { Platform, useColorScheme } from "react-native";

import { THEME } from "@/lib/theme";

type StackOptions = NonNullable<ComponentProps<typeof Stack>["screenOptions"]>;

/** Native iOS header: large title that collapses into a glass bar as content scrolls under it. */
export function useAdminStackOptions(): StackOptions {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = THEME[scheme];
  return {
    headerLargeTitle: true,
    headerTransparent: Platform.OS === "ios",
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerLargeStyle: { backgroundColor: "transparent" },
    headerBackButtonDisplayMode: "minimal",
    headerTintColor: colors.accent,
    headerTitleStyle: { color: colors.foreground },
    headerLargeTitleStyle: { color: colors.foreground },
    contentStyle: { backgroundColor: colors.background },
  } as StackOptions;
}

export type AdminTab = "(overview)" | "(appointments)" | "(customers)" | "(services)" | "(more)";

/** Detail pages live in every tab's stack, so pushing one keeps you in the tab you're in. */
export function useAdminTab(): AdminTab {
  const segments = useSegments() as string[];
  const tab = segments[1];
  return (
    tab === "(overview)" ||
    tab === "(appointments)" ||
    tab === "(customers)" ||
    tab === "(services)" ||
    tab === "(more)"
      ? tab
      : "(appointments)"
  ) as AdminTab;
}

export function appointmentHref(tab: AdminTab, id: string) {
  return { pathname: `/(admin)/${tab}/appointment/[id]`, params: { id } } as const;
}

export function customerHref(tab: AdminTab, id: string) {
  return { pathname: `/(admin)/${tab}/customer/[id]`, params: { id } } as const;
}
