import * as React from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, View } from "react-native";
import { useQuery } from "convex/react";
import { Stack, router } from "expo-router";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { Row, Section, Segmented, useColors } from "@/components/admin/list";
import { HeaderActions, customerHref } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDay, formatMoney, formatPhone } from "@/lib/format";

function Initials({ name }: { name?: string }) {
  const text = (name ?? "?")
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View className="h-9 w-9 items-center justify-center rounded-full bg-accent/15">
      <Text className="text-[14px] font-semibold text-accent">{text}</Text>
    </View>
  );
}

type Sort = "name" | "recent" | "spend" | "visits" | "newest";
const SORTS: Array<{ key: Sort; label: string }> = [
  { key: "name", label: "Name (A–Z)" },
  { key: "recent", label: "Last visit" },
  { key: "spend", label: "Top spenders" },
  { key: "visits", label: "Most visits" },
  { key: "newest", label: "Newest customers" },
];

type Filter = "all" | "regulars" | "new" | "inactive";
const FILTERS = [
  { key: "all", label: "All" },
  { key: "regulars", label: "Regulars" },
  { key: "new", label: "Never booked" },
  { key: "inactive", label: "Inactive" },
] as const;

function chooseSort(current: Sort, onPick: (s: Sort) => void) {
  const labels = SORTS.map((s) => (s.key === current ? `✓ ${s.label}` : s.label));
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: "Sort customers by", options: [...labels, "Cancel"], cancelButtonIndex: labels.length },
      (i) => i < SORTS.length && onPick(SORTS[i].key),
    );
  } else {
    Alert.alert("Sort customers by", undefined, [
      ...SORTS.map((s) => ({ text: s.label, onPress: () => onPick(s.key) })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
}

export default function AdminCustomersScreen() {
  const colors = useColors();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const customers = useQuery(api.users.listWithStats, isAdmin ? {} : "skip");
  const [search, setSearch] = React.useState("");
  const [sort, setSort] = React.useState<Sort>("name");
  const [filter, setFilter] = React.useState<Filter>("all");

  const summary = React.useMemo(() => {
    const all = customers ?? [];
    return {
      total: all.length,
      regulars: all.filter((c: any) => (c.timesServiced ?? 0) >= 2).length,
      revenue: all.reduce((sum: number, c: any) => sum + (c.totalSpent ?? 0), 0),
    };
  }, [customers]);

  const sections = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const byName = (a: any, b: any) => (a.name ?? "").localeCompare(b.name ?? "");
    const compare: Record<Sort, (a: any, b: any) => number> = {
      name: byName,
      recent: (a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || byName(a, b),
      spend: (a, b) => (b.totalSpent ?? 0) - (a.totalSpent ?? 0) || byName(a, b),
      visits: (a, b) => (b.timesServiced ?? 0) - (a.timesServiced ?? 0) || byName(a, b),
      newest: (a, b) => b._creationTime - a._creationTime,
    };
    const list = (customers ?? [])
      .filter((c: any) => {
        if (filter === "regulars" && (c.timesServiced ?? 0) < 2) return false;
        if (filter === "new" && (c.timesServiced ?? 0) > 0) return false;
        if (filter === "inactive" && c.status !== "inactive") return false;
        if (filter !== "inactive" && c.status === "inactive" && filter !== "all") return false;
        return !q ? true : [c.name, c.email, c.phone].filter(Boolean).some((f: string) => f.toLowerCase().includes(q));
      })
      .sort(compare[sort]);
    if (sort !== "name") return [{ letter: SORTS.find((s) => s.key === sort)!.label, items: list }];
    // A–Z sections, like Contacts.
    const groups: Array<{ letter: string; items: any[] }> = [];
    for (const c of list) {
      const letter = /[a-z]/i.test(c.name?.[0] ?? "") ? (c.name as string)[0].toUpperCase() : "#";
      const last = groups[groups.length - 1];
      if (last?.letter === letter) last.items.push(c);
      else groups.push({ letter, items: [c] });
    }
    return groups;
  }, [customers, search, sort, filter]);

  // What each row shows on the right depends on the sort.
  const rowValue = (c: any) => {
    if (sort === "recent") return c.lastVisit ? formatDay(c.lastVisit) : "No visits";
    if (sort === "visits") return `${c.timesServiced ?? 0} visit${c.timesServiced === 1 ? "" : "s"}`;
    if (sort === "newest") return new Date(c._creationTime).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return c.totalSpent ? formatMoney(c.totalSpent) : undefined;
  };

  return (
    <Screen native>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: "Name, email or phone",
            onChangeText: (e) => setSearch(e.nativeEvent.text),
            onCancelButtonPress: () => setSearch(""),
            hideWhenScrolling: false,
          },
        }}
      />
      <HeaderActions
        actions={[{ sf: "arrow.up.arrow.down", label: "Sort customers", onPress: () => chooseSort(sort, setSort) }]}
      />

      {customers !== undefined ? (
        <View className="flex-row overflow-hidden rounded-2xl bg-card">
          {[
            { label: "Customers", value: String(summary.total) },
            { label: "Regulars", value: String(summary.regulars) },
            { label: "Lifetime", value: formatMoney(summary.revenue) },
          ].map((s, i) => (
            <View key={s.label} className={i > 0 ? "flex-1 gap-0.5 border-l border-border/70 px-4 py-3" : "flex-1 gap-0.5 px-4 py-3"}>
              <Text className="text-[12px] text-muted-foreground">{s.label}</Text>
              <Text className="text-[19px] font-semibold tracking-[-0.3px]" numberOfLines={1} adjustsFontSizeToFit>
                {s.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <Segmented options={FILTERS} value={filter} onChange={setFilter} />

      {customers === undefined ? (
        <ActivityIndicator color={colors.accent} />
      ) : sections.length ? (
        sections.map((group) => (
          <Section key={group.letter} title={group.letter}>
            {group.items.map((c, i) => (
              <Row
                key={c._id}
                first={i === 0}
                title={c.name || c.email || "Customer"}
                subtitle={[formatPhone(c.phone), c.timesServiced ? `${c.timesServiced} visit${c.timesServiced === 1 ? "" : "s"}` : null]
                  .filter(Boolean)
                  .join(" · ")}
                value={rowValue(c)}
                leading={<Initials name={c.name} />}
                onPress={() => router.push(customerHref("(customers)", c._id) as any)}
              />
            ))}
          </Section>
        ))
      ) : (
        <Section>
          <Row first title={search ? "No matches" : "No customers yet"} />
        </Section>
      )}
    </Screen>
  );
}
