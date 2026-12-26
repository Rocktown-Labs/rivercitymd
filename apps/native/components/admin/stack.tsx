import { Stack, useSegments } from "expo-router";
import type { ComponentProps } from "react";
import { Platform, Pressable, Text, View, useColorScheme } from "react-native";
import { SymbolView, type SFSymbol } from "expo-symbols";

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

/** Icon buttons in the native header's right side (glass on iOS 26). */
export function HeaderActions({
  actions,
}: {
  actions: Array<{ sf: SFSymbol; label: string; onPress: () => void; disabled?: boolean }>;
}) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const tint = THEME[scheme].accent;
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <View style={{ flexDirection: "row", gap: 16, paddingHorizontal: 6 }}>
            {actions.map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={a.onPress}
                disabled={a.disabled}
                hitSlop={8}
                style={{ opacity: a.disabled ? 0.4 : 1 }}
              >
                {Platform.OS === "ios" ? (
                  <SymbolView name={a.sf} size={21} tintColor={tint} weight="medium" style={{ width: 24, height: 24 }} />
                ) : (
                  <Text style={{ color: tint, fontWeight: "600" }}>{a.label}</Text>
                )}
              </Pressable>
            ))}
          </View>
        ),
      }}
    />
  );
}

/** The native search field under the large title. */
export function HeaderSearch({ placeholder, onChange }: { placeholder: string; onChange: (text: string) => void }) {
  return (
    <Stack.Screen
      options={{
        headerSearchBarOptions: {
          placeholder,
          hideWhenScrolling: false,
          onChangeText: (e) => onChange(e.nativeEvent.text),
          onCancelButtonPress: () => onChange(""),
        },
      }}
    />
  );
}
