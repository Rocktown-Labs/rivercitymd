import * as React from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, View } from "react-native";
import { useQuery } from "convex/react";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { Icon, Row, Section, Segmented, useColors } from "@/components/admin/list";
import { ServiceEditorSheet, type ServiceType } from "@/components/admin/service-editor-sheet";
import { HeaderActions, HeaderSearch } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDuration, formatMoney } from "@/lib/format";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "standard", label: "Packages" },
  { key: "addon", label: "Add-ons" },
  { key: "subscription", label: "Plans" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const GROUP_TITLES: Record<ServiceType, string> = {
  standard: "Packages",
  addon: "Add-ons",
  subscription: "Maintenance plans",
};

function offeredPrices(service: any): Array<{ name: string; price: number }> {
  return (service.vehiclePrices ?? [])
    .filter((p: any) => p.isAvailable && p.price > 0)
    .map((p: any) => ({ name: p.vehicleType?.name ?? "Vehicle", price: p.price }))
    .sort((a: any, b: any) => a.price - b.price);
}

/** One service: name and description on the left, its starting price on the right, prices per vehicle below. */
function ServiceRow({ service, first, onPress }: { service: any; first: boolean; onPress: () => void }) {
  const colors = useColors();
  const prices = offeredPrices(service);
  const from = prices[0]?.price;
  const sameEverywhere = prices.length > 0 && prices.every((p) => p.price === from);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${service.name}${from ? `, from ${formatMoney(from)}` : ""}`}
      onPress={onPress}
      unstable_pressDelay={0}
      className="active:bg-secondary"
    >
      <View className="px-4">
        <View className={first ? "gap-2 py-3.5" : "gap-2 border-t border-border/70 py-3.5"}>
          <View className="flex-row items-start gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="text-[16px] font-semibold leading-[21px] text-foreground" numberOfLines={2}>
                {service.name}
              </Text>
              <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={2}>
                {service.description}
              </Text>
            </View>
            <View className="items-end gap-0.5 pl-1">
              {from !== undefined ? (
                <>
                  {!sameEverywhere ? <Text className="text-[11px] font-medium text-muted-foreground">from</Text> : null}
                  <Text className="text-[17px] font-semibold text-foreground">{formatMoney(from)}</Text>
                </>
              ) : (
                <Text className="text-[13px] text-muted-foreground">No price</Text>
              )}
            </View>
          </View>
          <View className="flex-row flex-wrap items-center gap-1.5">
            {!service.isActive ? (
              <View className="rounded-full bg-destructive/10 px-2 py-0.5">
                <Text className="text-[12px] font-semibold text-destructive">Hidden</Text>
              </View>
            ) : null}
            {service.duration ? (
              <View className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
                <Icon sf="clock" size={11} color={colors.mutedForeground} />
                <Text className="text-[12px] font-medium text-muted-foreground">{formatDuration(service.duration)}</Text>
              </View>
            ) : null}
            {!sameEverywhere
              ? prices.slice(0, 4).map((p) => (
                  <View key={p.name} className="rounded-full bg-secondary px-2 py-0.5">
                    <Text className="text-[12px] font-medium text-muted-foreground">
                      {p.name} {formatMoney(p.price)}
                    </Text>
                  </View>
                ))
              : null}
            {!sameEverywhere && prices.length > 4 ? (
              <Text className="text-[12px] text-muted-foreground">+{prices.length - 4}</Text>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function chooseNewType(onPick: (t: ServiceType) => void) {
  const options: Array<{ t: ServiceType; label: string }> = [
    { t: "standard", label: "Package" },
    { t: "addon", label: "Add-on" },
    { t: "subscription", label: "Maintenance plan" },
  ];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: "Add a service", options: [...options.map((o) => o.label), "Cancel"], cancelButtonIndex: options.length },
      (i) => i < options.length && onPick(options[i].t),
    );
  } else {
    Alert.alert("Add a service", undefined, [
      ...options.map((o) => ({ text: o.label, onPress: () => onPick(o.t) })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
}

export default function AdminServicesScreen() {
  const colors = useColors();
  const services = useQuery(api.services.list, {});
  const [filter, setFilter] = React.useState<Filter>("all");
  const [search, setSearch] = React.useState("");
  const [editing, setEditing] = React.useState<any | null>(null);
  const [creating, setCreating] = React.useState<ServiceType | null>(null);

  const groups = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (services ?? []).filter((s: any) => {
      const type: ServiceType = s.serviceType ?? "standard";
      if (filter !== "all" && type !== filter) return false;
      return !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
    });
    return (["standard", "addon", "subscription"] as const)
      .map((t) => ({
        type: t,
        items: list
          .filter((s: any) => (s.serviceType ?? "standard") === t)
          .sort((a: any, b: any) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)),
      }))
      .filter((g) => g.items.length);
  }, [services, filter, search]);

  // Keep the open editor in step with live data.
  const editingLive = editing ? (services ?? []).find((s: any) => s._id === editing._id) ?? editing : null;

  return (
    <Screen native>
      <HeaderActions actions={[{ sf: "plus", label: "Add a service", onPress: () => chooseNewType(setCreating) }]} />
      <HeaderSearch placeholder="Search services" onChange={setSearch} />

      <Segmented options={FILTERS} value={filter} onChange={setFilter} />

      {services === undefined ? (
        <ActivityIndicator color={colors.accent} />
      ) : groups.length ? (
        groups.map((g) => (
          <Section key={g.type} title={`${GROUP_TITLES[g.type]} · ${g.items.length}`}>
            {g.items.map((s: any, i: number) => (
              <ServiceRow key={s._id} service={s} first={i === 0} onPress={() => setEditing(s)} />
            ))}
          </Section>
        ))
      ) : (
        <Section>
          <Row first title={search ? "No services match" : "No services yet"} />
        </Section>
      )}

      <ServiceEditorSheet visible={Boolean(editing)} service={editingLive} onClose={() => setEditing(null)} />
      <ServiceEditorSheet
        visible={creating !== null}
        initialType={creating ?? "standard"}
        onClose={() => setCreating(null)}
      />
    </Screen>
  );
}
