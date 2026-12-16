import * as React from "react";
import { ActivityIndicator, Alert, Linking, Pressable, Switch, View } from "react-native";
import { useMutation, useQuery } from "convex/react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import type { SFSymbol } from "expo-symbols";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";

import { AppointmentRow } from "@/components/admin/appointment-row";
import { Icon, IconTile, Row, Section, Stat, useColors } from "@/components/admin/list";
import { Sheet } from "@/components/admin/sheet";
import { appointmentHref, useAdminTab } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { formatDay, formatMoney, formatPhone, vehicleLabel } from "@/lib/format";

function Contact({ sf, label, onPress, disabled }: { sf: SFSymbol; label: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className={`flex-1 items-center gap-1.5 rounded-2xl bg-card py-3 active:bg-secondary ${disabled ? "opacity-40" : ""}`}
    >
      <Icon sf={sf} size={20} color={colors.accent} />
      <Text className="text-[12px] font-medium" style={{ color: colors.accent }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = id as Id<"users">;
  const tab = useAdminTab();
  const colors = useColors();
  const details = useQuery(api.users.getByIdWithDetails, id ? { userId } : "skip");
  const updateUser = useMutation(api.users.update);
  const [editing, setEditing] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  if (details === undefined) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  const user = details?.user;
  if (!user) {
    return (
      <Screen native>
        <Section>
          <Row first title="Customer not found" />
        </Section>
      </Screen>
    );
  }

  const appointments = [...(details.appointments ?? [])].sort((a: any, b: any) =>
    `${b.scheduledDate} ${b.scheduledTime}`.localeCompare(`${a.scheduledDate} ${a.scheduledTime}`),
  );
  const invoices = details.invoices ?? [];
  const vehicles = details.vehicles ?? [];
  const isActive = user.status !== "inactive";
  const lastVisit = appointments.find((a: any) => a.status === "completed");

  const save = async (patch: { notes?: string; status?: "active" | "inactive" }) => {
    setSaving(true);
    try {
      await updateUser({
        userId,
        notes: patch.notes !== undefined ? patch.notes.trim() || undefined : user.notes,
        status: patch.status ?? (isActive ? "active" : "inactive"),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } catch (err) {
      Alert.alert("Couldn't save that", err instanceof Error ? err.message : "Please try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen native>
      <Stack.Screen options={{ title: user.name ?? "Customer" }} />

      <View className="items-center gap-1 pt-2">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-accent/15">
          <Text className="text-[30px] font-semibold text-accent">
            {(user.name ?? "?")
              .split(" ")
              .map((p: string) => p[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </Text>
        </View>
        <Text className="mt-2 text-[24px] font-bold tracking-[-0.4px]">{user.name ?? "Customer"}</Text>
        <Text className="text-[14px] text-muted-foreground">
          {lastVisit ? `Last visit ${formatDay(lastVisit.scheduledDate)}` : "No completed visits yet"}
        </Text>
      </View>

      <View className="flex-row gap-2.5">
        <Contact sf="phone.fill" label="Call" disabled={!user.phone} onPress={() => void Linking.openURL(`tel:${user.phone}`)} />
        <Contact sf="message.fill" label="Text" disabled={!user.phone} onPress={() => void Linking.openURL(`sms:${user.phone}`)} />
        <Contact sf="envelope.fill" label="Email" disabled={!user.email} onPress={() => void Linking.openURL(`mailto:${user.email}`)} />
      </View>

      <View className="flex-row gap-2.5">
        <Stat label="Lifetime spend" value={formatMoney(user.totalSpent)} />
        <Stat label="Visits" value={String(user.timesServiced ?? 0)} />
        <Stat label="Vehicles" value={String(vehicles.length)} />
      </View>

      <Section title="Contact">
        <Row first title="Phone" value={formatPhone(user.phone) || "—"} chevron={false} />
        <Row title="Email" value={user.email || "—"} chevron={false} />
        <Row
          title={user.address?.street || "No address on file"}
          subtitle={[user.address?.city, user.address?.state].filter(Boolean).join(", ") || undefined}
          leading={<IconTile sf="mappin.and.ellipse" tint="#d14a4a" />}
        />
      </Section>

      {vehicles.length ? (
        <Section title="Garage">
          {vehicles.map((v: any, i: number) => (
            <Row
              key={v._id}
              first={i === 0}
              title={vehicleLabel(v)}
              value={v.color || v.size || undefined}
              leading={<IconTile sf="car.fill" tint="#4a5568" />}
            />
          ))}
        </Section>
      ) : null}

      <Section title={`Appointments (${appointments.length})`}>
        {appointments.length ? (
          appointments.slice(0, 10).map((apt: any, i: number) => (
            <AppointmentRow
              key={apt._id}
              first={i === 0}
              appointment={{ ...apt, user }}
              onPress={() => router.push(appointmentHref(tab, apt._id) as any)}
            />
          ))
        ) : (
          <Row first title="No appointments yet" />
        )}
      </Section>

      {invoices.length ? (
        <Section title="Invoices">
          {invoices.slice(0, 6).map((inv: any, i: number) => (
            <Row
              key={inv._id}
              first={i === 0}
              title={inv.invoiceNumber}
              subtitle={inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
              value={formatMoney(inv.total)}
            />
          ))}
        </Section>
      ) : null}

      <Section title="Notes" footer="Only you can see these.">
        <Row
          first
          title={user.notes || "Add a note"}
          leading={<IconTile sf="note.text" tint="#c9a227" />}
          onPress={() => {
            setNotes(user.notes ?? "");
            setEditing(true);
          }}
        />
      </Section>

      <Section footer="Inactive customers stay in your records but drop out of campaigns.">
        <Row
          first
          title="Active customer"
          chevron={false}
          trailing={
            <Switch
              value={isActive}
              disabled={saving}
              onValueChange={(value) => void save({ status: value ? "active" : "inactive" })}
              trackColor={{ true: colors.accent }}
            />
          }
        />
      </Section>

      <Sheet
        visible={editing}
        title="Customer notes"
        onClose={() => setEditing(false)}
        busy={saving}
        onConfirm={async () => {
          if (await save({ notes })) setEditing(false);
        }}
      >
        <Input value={notes} onChangeText={setNotes} placeholder="Preferences, gate codes, anything to remember" multiline autoFocus />
      </Sheet>
    </Screen>
  );
}
