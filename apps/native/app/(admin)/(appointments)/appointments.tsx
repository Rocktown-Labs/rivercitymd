import * as React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useQuery } from "convex/react";
import { Stack, router } from "expo-router";
import * as Haptics from "expo-haptics";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { AppointmentRow } from "@/components/admin/appointment-row";
import { Row, Section, useColors } from "@/components/admin/list";
import { appointmentHref } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDay, isPastDay } from "@/lib/format";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
] as const;
type Segment = (typeof SEGMENTS)[number]["key"];

function Segmented({ value, onChange }: { value: Segment; onChange: (v: Segment) => void }) {
  return (
    <View className="flex-row rounded-[10px] bg-secondary p-[3px]">
      {SEGMENTS.map((s) => {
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
            className={cn("flex-1 items-center rounded-[8px] py-1.5", on && "bg-card shadow-sm shadow-black/10")}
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

export default function AdminAppointmentsScreen() {
  const colors = useColors();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const appointments = useQuery(api.appointments.listWithDetails, isAdmin ? {} : "skip");
  const [segment, setSegment] = React.useState<Segment>("upcoming");
  const [search, setSearch] = React.useState("");

  const days = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (appointments ?? []).filter((a: any) => {
      if (segment === "cancelled" && a.status !== "cancelled") return false;
      if (segment !== "cancelled" && a.status === "cancelled") return false;
      const past = isPastDay(a.scheduledDate) || a.status === "completed";
      if (segment === "upcoming" && past) return false;
      if (segment === "past" && !past) return false;
      if (!q) return true;
      return [a.user?.name, a.user?.email, a.user?.phone, a.location?.street, a.location?.city, formatDay(a.scheduledDate)]
        .filter(Boolean)
        .some((field: string) => field.toLowerCase().includes(q));
    });
    const asc = segment === "upcoming";
    list.sort((a: any, b: any) => {
      const cmp = `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`);
      return asc ? cmp : -cmp;
    });
    const groups: Array<{ day: string; items: any[] }> = [];
    for (const apt of list) {
      const last = groups[groups.length - 1];
      if (last?.day === apt.scheduledDate) last.items.push(apt);
      else groups.push({ day: apt.scheduledDate, items: [apt] });
    }
    return groups;
  }, [appointments, segment, search]);

  return (
    <Screen native>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: "Name, phone, street or day",
            onChangeText: (e) => setSearch(e.nativeEvent.text),
            onCancelButtonPress: () => setSearch(""),
            hideWhenScrolling: false,
          },
        }}
      />
      <Segmented value={segment} onChange={setSegment} />

      {appointments === undefined ? (
        <ActivityIndicator color={colors.accent} />
      ) : days.length ? (
        days.map((group) => (
          <Section key={group.day} title={formatDay(group.day)}>
            {group.items.map((apt, i) => (
              <AppointmentRow
                key={apt._id}
                first={i === 0}
                appointment={apt}
                onPress={() => router.push(appointmentHref("(appointments)", apt._id) as any)}
              />
            ))}
          </Section>
        ))
      ) : (
        <Section>
          <Row
            first
            title={search ? "No matches" : segment === "upcoming" ? "Nothing scheduled" : "Nothing here yet"}
            subtitle={search ? "Try a name, phone number or street." : undefined}
          />
        </Section>
      )}
    </Screen>
  );
}
