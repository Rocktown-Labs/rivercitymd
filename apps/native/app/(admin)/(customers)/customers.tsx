import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useQuery } from "convex/react";
import { Stack, router } from "expo-router";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { Row, Section, useColors } from "@/components/admin/list";
import { customerHref } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatMoney, formatPhone } from "@/lib/format";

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

export default function AdminCustomersScreen() {
  const colors = useColors();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const customers = useQuery(api.users.listWithStats, isAdmin ? {} : "skip");
  const [search, setSearch] = React.useState("");

  const sections = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (customers ?? [])
      .filter((c: any) =>
        !q ? true : [c.name, c.email, c.phone].filter(Boolean).some((f: string) => f.toLowerCase().includes(q)),
      )
      .sort((a: any, b: any) => (a.name ?? "").localeCompare(b.name ?? ""));
    // A–Z sections, like Contacts.
    const groups: Array<{ letter: string; items: any[] }> = [];
    for (const c of list) {
      const letter = /[a-z]/i.test(c.name?.[0] ?? "") ? (c.name as string)[0].toUpperCase() : "#";
      const last = groups[groups.length - 1];
      if (last?.letter === letter) last.items.push(c);
      else groups.push({ letter, items: [c] });
    }
    return groups;
  }, [customers, search]);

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
                value={c.totalSpent ? formatMoney(c.totalSpent) : undefined}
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
