import * as React from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { useAction, useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { ChoiceRow, DateTimeRow, FieldRow, TextRow, ToggleRow } from "@/components/admin/form";
import { IconTile, Row, Section, useColors } from "@/components/admin/list";
import { Sheet } from "@/components/admin/sheet";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDay, formatMoney, formatTime } from "@/lib/format";

const num = (v: string, fallback = 0) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isFinite(n) ? n : fallback;
};
const list = (v: string) =>
  v
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Hour = { dayOfWeek: number; startTime: string; endTime: string; isActive: boolean };
type SheetName = "business" | "deposit" | "pet" | "travel" | "hours" | "timeoff" | "recipients";

const BLOCK_TYPES = [
  { key: "time_off", label: "Time off" },
  { key: "maintenance", label: "Maintenance" },
  { key: "other", label: "Other" },
] as const;

const TIERS = [
  { key: "short", label: "Tier 1" },
  { key: "mid", label: "Tier 2" },
  { key: "long", label: "Tier 3" },
] as const;

function errorText(err: unknown) {
  return err instanceof Error ? err.message.replace(/^.*Uncaught (Convex)?Error: /, "") : "Please try again.";
}

/**
 * Business settings, read like iOS Settings: each row shows the current value,
 * and tapping it opens a sheet that edits just that one thing.
 */
export default function AdminSettingsScreen() {
  const colors = useColors();
  const business = useQuery(api.business.get);
  const deposit = useQuery(api.depositSettings.get);
  const pet = useQuery(api.petFeeSettings.get);
  const travel = useQuery(api.travelFeeSettings.get);
  const businessHours = useQuery(api.availability.getBusinessHours);
  const [range] = React.useState(() => {
    const now = new Date();
    const iso = (d: Date) => d.toISOString().split("T")[0];
    return { startDate: iso(now), endDate: iso(new Date(now.getTime() + 365 * 864e5)) };
  });
  const timeBlocks = useQuery(api.availability.getBlockedTimes, range);

  const updateBusiness = useMutation(api.business.update);
  const updateDeposit = useMutation(api.depositSettings.upsert);
  const updatePet = useMutation(api.petFeeSettings.upsert);
  const setHoursMutation = useMutation(api.availability.setBusinessHours);
  const addTimeBlock = useMutation(api.availability.addTimeBlock);
  const deleteTimeBlock = useMutation(api.availability.deleteTimeBlock);
  const saveTravel = useAction(api.travelFeeSettings.validateOriginAndUpsert);

  const [sheet, setSheet] = React.useState<SheetName | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [d, setD] = React.useState<Record<string, string>>({});
  const [flags, setFlags] = React.useState<Record<string, boolean>>({});
  const [hours, setHours] = React.useState<Hour[]>([]);
  const [editDay, setEditDay] = React.useState(1);

  const field = (k: string) => d[k] ?? "";
  const setField = (k: string) => (v: string) => setD((x) => ({ ...x, [k]: v }));
  const flag = (k: string) => flags[k] ?? false;
  const setFlag = (k: string) => (v: boolean) => setFlags((x) => ({ ...x, [k]: v }));

  const notif = business?.notificationSettings;
  const schedule: Hour[] = React.useMemo(
    () =>
      DAYS.map((_, i) => {
        const h = businessHours?.find((x: any) => x.dayOfWeek === i);
        return {
          dayOfWeek: i,
          startTime: h?.startTime ?? "08:00",
          endTime: h?.endTime ?? "18:00",
          isActive: h?.isActive ?? i !== 0,
        };
      }),
    [businessHours],
  );

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await task();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSheet(null);
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Couldn't save", errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const saveBusiness = (patch: Partial<{ notificationSettings: any }> & Record<string, any> = {}) =>
    updateBusiness({
      id: business?._id,
      name: business?.name ?? "",
      owner: business?.owner ?? "",
      address: business?.address ?? "",
      cityStateZip: business?.cityStateZip ?? "",
      country: business?.country ?? "US",
      notificationSettings: {
        emailNotifications: notif?.emailNotifications ?? true,
        smsNotifications: notif?.smsNotifications ?? true,
        marketingEmails: notif?.marketingEmails ?? false,
        adminEmailRecipients: notif?.adminEmailRecipients ?? [],
        adminSmsRecipients: notif?.adminSmsRecipients ?? [],
      },
      ...patch,
    } as any);

  const open = (name: SheetName, day?: number) => {
    setD({
      name: business?.name ?? "",
      owner: business?.owner ?? "",
      address: business?.address ?? "",
      cityStateZip: business?.cityStateZip ?? "",
      country: business?.country ?? "US",
      deposit: String(deposit?.amountPerVehicle ?? 50),
      petSmall: String(pet?.basePriceSmall ?? 40),
      petMedium: String(pet?.basePriceMedium ?? 50),
      petLarge: String(pet?.basePriceLarge ?? 60),
      petTime: String(pet?.timeAddMinutes ?? 30),
      originStreet: travel?.originStreet ?? "",
      originCity: travel?.originCity ?? "Little Rock",
      originState: travel?.originState ?? "AR",
      originZip: travel?.originZip ?? "",
      freeRadius: String(travel?.freeRadiusMiles ?? 20),
      shortMax: String(travel?.shortRangeMaxMiles ?? 30),
      midMax: String(travel?.midRangeMaxMiles ?? 45),
      longMax: String(travel?.longRangeMaxMiles ?? 60),
      shortFee: String(travel?.shortRangeFee ?? 0),
      midFee: String(travel?.midRangeFee ?? 0),
      longFee: String(travel?.longRangeFee ?? 0),
      shortBuffer: String(travel?.shortRangeBufferMinutes ?? 15),
      midBuffer: String(travel?.midRangeBufferMinutes ?? 30),
      longBuffer: String(travel?.longRangeBufferMinutes ?? 45),
      overage: String(travel?.perMileRateAfterLongRange ?? 0),
      emails: (notif?.adminEmailRecipients ?? []).join(", "),
      phones: (notif?.adminSmsRecipients ?? []).join(", "),
      blockDate: (() => {
        const t = new Date();
        return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
      })(),
      blockStart: "09:00",
      blockEnd: "17:00",
      blockReason: "",
      blockType: "time_off",
    });
    setFlags({ petOn: pet?.isActive ?? true, travelOn: travel?.isActive ?? true, allDay: true });
    setHours(schedule);
    if (day !== undefined) setEditDay(day);
    setSheet(name);
  };

  if (business === undefined) {
    return (
      <Screen native>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const travelSummary = travel?.isActive ? `Free within ${travel.freeRadiusMiles} mi` : "Off";
  const petSummary = pet?.isActive
    ? pet.basePriceSmall === pet.basePriceLarge
      ? `${formatMoney(pet.basePriceSmall)} per vehicle`
      : `${formatMoney(pet.basePriceSmall)}–${formatMoney(pet.basePriceLarge)}`
    : "Off";
  const day = hours[editDay] ?? schedule[editDay];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <Screen native>
      {/* The business at a glance */}
      <Section>
        <Row
          first
          title={business?.name || "Your business"}
          subtitle={[business?.owner, [business?.address, business?.cityStateZip].filter(Boolean).join(", ")].filter(Boolean).join("\n")}
          leading={<IconTile sf="building.2.fill" tint={colors.accent} />}
          action="Edit"
          onPress={() => open("business")}
        />
      </Section>

      <Section title="Booking & fees" footer="These apply to new bookings right away.">
        <Row
          first
          title="Booking deposit"
          value={`${formatMoney(deposit?.amountPerVehicle ?? 0)} / vehicle`}
          leading={<IconTile sf="creditcard.fill" tint="#2f9e5b" />}
          onPress={() => open("deposit")}
        />
        <Row
          title="Pet hair fee"
          value={petSummary}
          leading={<IconTile sf="pawprint.fill" tint="#c9772a" />}
          onPress={() => open("pet")}
        />
        <Row
          title="Travel fees"
          value={travelSummary}
          leading={<IconTile sf="car.fill" tint="#5b6ee1" />}
          onPress={() => open("travel")}
        />
      </Section>

      <Section title="Hours">
        {schedule.map((h, i) => (
          <Row
            key={h.dayOfWeek}
            first={i === 0}
            title={DAYS[h.dayOfWeek]}
            value={h.isActive ? `${formatTime(h.startTime)} – ${formatTime(h.endTime)}` : "Closed"}
            onPress={() => open("hours", h.dayOfWeek)}
          />
        ))}
      </Section>

      <Section title="Time off" footer="Blocked times can't be booked.">
        {(timeBlocks ?? []).map((tb: any, i: number) => (
          <Row
            key={tb._id}
            first={i === 0}
            title={`${formatDay(tb.date)} · ${formatTime(tb.startTime)}–${formatTime(tb.endTime)}`}
            subtitle={tb.reason}
            action="Remove"
            onPress={() =>
              Alert.alert("Remove this time off?", "Customers can book this time again.", [
                { text: "Keep", style: "cancel" },
                { text: "Remove", style: "destructive", onPress: () => void deleteTimeBlock({ timeBlockId: tb._id }) },
              ])
            }
          />
        ))}
        <Row
          first={!timeBlocks?.length}
          title="Add time off"
          leading={<IconTile sf="calendar.badge.minus" tint="#d14a4a" />}
          onPress={() => open("timeoff")}
        />
      </Section>

      <Section title="Notifications">
        <ToggleRow
          first
          label="Email notifications"
          value={notif?.emailNotifications ?? true}
          onValueChange={(v) => void saveBusiness({ notificationSettings: { ...notif, emailNotifications: v } })}
        />
        <ToggleRow
          label="Text notifications"
          value={notif?.smsNotifications ?? true}
          onValueChange={(v) => void saveBusiness({ notificationSettings: { ...notif, smsNotifications: v } })}
        />
        <ToggleRow
          label="Marketing emails"
          value={notif?.marketingEmails ?? false}
          onValueChange={(v) => void saveBusiness({ notificationSettings: { ...notif, marketingEmails: v } })}
        />
        <Row
          title="Who gets alerts"
          subtitle={
            [
              notif?.adminEmailRecipients?.length ? `${notif.adminEmailRecipients.length} email` : null,
              notif?.adminSmsRecipients?.length ? `${notif.adminSmsRecipients.length} phone` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "No one yet"
          }
          onPress={() => open("recipients")}
        />
      </Section>

      {/* ── Sheets ── */}
      <Sheet
        visible={sheet === "business"}
        title="Business"
        onClose={() => setSheet(null)}
        busy={busy}
        confirmDisabled={!field("name").trim()}
        onConfirm={() =>
          void run(() =>
            saveBusiness({
              name: field("name").trim(),
              owner: field("owner").trim(),
              address: field("address").trim(),
              cityStateZip: field("cityStateZip").trim(),
              country: field("country").trim() || "US",
            }),
          )
        }
      >
        <Section>
          <FieldRow first label="Name" value={field("name")} onChangeText={setField("name")} placeholder="Business name" />
          <FieldRow label="Owner" value={field("owner")} onChangeText={setField("owner")} placeholder="Your name" />
        </Section>
        <Section title="Address">
          <TextRow first value={field("address")} onChangeText={setField("address")} placeholder="Street" />
          <TextRow value={field("cityStateZip")} onChangeText={setField("cityStateZip")} placeholder="City, state ZIP" />
          <FieldRow label="Country" value={field("country")} onChangeText={setField("country")} />
        </Section>
      </Sheet>

      <Sheet
        visible={sheet === "deposit"}
        title="Booking deposit"
        onClose={() => setSheet(null)}
        busy={busy}
        onConfirm={() => void run(() => updateDeposit({ amountPerVehicle: num(field("deposit"), 50) }))}
      >
        <Section footer="Charged per vehicle when a customer books online, to hold their spot. It comes off the final invoice.">
          <FieldRow first label="Per vehicle" value={field("deposit")} onChangeText={setField("deposit")} keyboardType="decimal-pad" prefix="$" />
        </Section>
      </Sheet>

      <Sheet
        visible={sheet === "pet"}
        title="Pet hair fee"
        onClose={() => setSheet(null)}
        busy={busy}
        onConfirm={() =>
          void run(() =>
            updatePet({
              basePriceSmall: num(field("petSmall")),
              basePriceMedium: num(field("petMedium")),
              basePriceLarge: num(field("petLarge")),
              timeAddMinutes: num(field("petTime"), 30),
              isActive: flag("petOn"),
            }),
          )
        }
      >
        <Section footer="Added per vehicle when a customer says there's pet hair.">
          <ToggleRow first label="Charge for pet hair" value={flag("petOn")} onValueChange={setFlag("petOn")} />
        </Section>
        {flag("petOn") ? (
          <>
            <Section title="Fee by vehicle size">
              <FieldRow first label="Small" value={field("petSmall")} onChangeText={setField("petSmall")} keyboardType="decimal-pad" prefix="$" />
              <FieldRow label="Standard / mid-size" value={field("petMedium")} onChangeText={setField("petMedium")} keyboardType="decimal-pad" prefix="$" />
              <FieldRow label="Large SUV / truck" value={field("petLarge")} onChangeText={setField("petLarge")} keyboardType="decimal-pad" prefix="$" />
            </Section>
            <Section>
              <FieldRow first label="Extra time" value={field("petTime")} onChangeText={setField("petTime")} keyboardType="number-pad" suffix="min" />
            </Section>
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={sheet === "travel"}
        title="Travel fees"
        onClose={() => setSheet(null)}
        busy={busy}
        onConfirm={() =>
          void run(() =>
            saveTravel({
              originStreet: field("originStreet").trim(),
              originCity: field("originCity").trim(),
              originState: field("originState").trim().toUpperCase(),
              originZip: field("originZip").trim(),
              freeRadiusMiles: num(field("freeRadius"), 20),
              shortRangeMaxMiles: num(field("shortMax"), 30),
              midRangeMaxMiles: num(field("midMax"), 45),
              longRangeMaxMiles: num(field("longMax"), 60),
              shortRangeFee: num(field("shortFee")),
              midRangeFee: num(field("midFee")),
              longRangeFee: num(field("longFee")),
              perMileRateAfterLongRange: num(field("overage")),
              shortRangeBufferMinutes: num(field("shortBuffer"), 15),
              midRangeBufferMinutes: num(field("midBuffer"), 30),
              longRangeBufferMinutes: num(field("longBuffer"), 45),
              isActive: flag("travelOn"),
            }),
          )
        }
      >
        <Section>
          <ToggleRow first label="Charge for travel" value={flag("travelOn")} onValueChange={setFlag("travelOn")} />
        </Section>
        <Section title="Distance is measured from" footer="We check this address with Maps when you save.">
          <TextRow first value={field("originStreet")} onChangeText={setField("originStreet")} placeholder="Street" />
          <FieldRow label="City" value={field("originCity")} onChangeText={setField("originCity")} />
          <FieldRow label="State" value={field("originState")} onChangeText={setField("originState")} autoCapitalize="characters" />
          <FieldRow label="ZIP" value={field("originZip")} onChangeText={setField("originZip")} keyboardType="number-pad" />
        </Section>
        <Section footer="Travel is free inside this distance.">
          <FieldRow first label="Free within" value={field("freeRadius")} onChangeText={setField("freeRadius")} keyboardType="decimal-pad" suffix="mi" />
        </Section>
        {TIERS.map((t, i) => {
          const from = i === 0 ? field("freeRadius") : field(`${TIERS[i - 1].key}Max`);
          return (
            <Section key={t.key} title={`${t.label} · ${from || "…"}–${field(`${t.key}Max`) || "…"} mi`}>
              <FieldRow first label="Up to" value={field(`${t.key}Max`)} onChangeText={setField(`${t.key}Max`)} keyboardType="decimal-pad" suffix="mi" />
              <FieldRow label="Fee" value={field(`${t.key}Fee`)} onChangeText={setField(`${t.key}Fee`)} keyboardType="decimal-pad" prefix="$" />
              <FieldRow label="Drive time added" value={field(`${t.key}Buffer`)} onChangeText={setField(`${t.key}Buffer`)} keyboardType="number-pad" suffix="min" />
            </Section>
          );
        })}
        <Section footer={`For every mile past ${field("longMax") || "tier 3"} mi.`}>
          <FieldRow first label="Beyond tier 3" value={field("overage")} onChangeText={setField("overage")} keyboardType="decimal-pad" prefix="$" suffix="/ mi" />
        </Section>
      </Sheet>

      <Sheet
        visible={sheet === "hours"}
        title={DAYS[editDay]}
        onClose={() => setSheet(null)}
        busy={busy}
        onConfirm={() => void run(() => setHoursMutation({ schedule: hours }))}
      >
        {day ? (
          <Section>
            <ToggleRow
              first
              label="Open"
              value={day.isActive}
              onValueChange={(v) => setHours((hs) => hs.map((h) => (h.dayOfWeek === editDay ? { ...h, isActive: v } : h)))}
            />
            {day.isActive ? (
              <>
                <DateTimeRow
                  mode="time"
                  label="Opens"
                  value={day.startTime}
                  onChange={(v) => setHours((hs) => hs.map((h) => (h.dayOfWeek === editDay ? { ...h, startTime: v } : h)))}
                />
                <DateTimeRow
                  mode="time"
                  label="Closes"
                  value={day.endTime}
                  onChange={(v) => setHours((hs) => hs.map((h) => (h.dayOfWeek === editDay ? { ...h, endTime: v } : h)))}
                />
              </>
            ) : null}
          </Section>
        ) : null}
        <Section>
          <Row
            first
            title={`Use these hours for every open day`}
            action="Apply"
            onPress={() =>
              setHours((hs) => hs.map((h) => (h.isActive ? { ...h, startTime: day.startTime, endTime: day.endTime } : h)))
            }
          />
        </Section>
      </Sheet>

      <Sheet
        visible={sheet === "timeoff"}
        title="Add time off"
        confirmLabel="Add"
        onClose={() => setSheet(null)}
        busy={busy}
        confirmDisabled={!field("blockDate") || !field("blockReason").trim()}
        onConfirm={() =>
          void run(() =>
            addTimeBlock({
              date: field("blockDate"),
              startTime: flag("allDay") ? "00:00" : field("blockStart"),
              endTime: flag("allDay") ? "23:59" : field("blockEnd"),
              reason: field("blockReason").trim(),
              type: field("blockType") as "time_off" | "maintenance" | "other",
            }),
          )
        }
      >
        <Section>
          <DateTimeRow first mode="date" label="Date" value={field("blockDate")} onChange={setField("blockDate")} minimumDate={today} />
          <ToggleRow label="All day" value={flag("allDay")} onValueChange={setFlag("allDay")} />
          {!flag("allDay") ? (
            <>
              <DateTimeRow mode="time" label="From" value={field("blockStart")} onChange={setField("blockStart")} />
              <DateTimeRow mode="time" label="Until" value={field("blockEnd")} onChange={setField("blockEnd")} />
            </>
          ) : null}
        </Section>
        <Section>
          <ChoiceRow first label="Kind" options={BLOCK_TYPES} value={field("blockType") as any} onChange={setField("blockType")} />
          <TextRow value={field("blockReason")} onChangeText={setField("blockReason")} placeholder="Reason, e.g. Holiday" />
        </Section>
      </Sheet>

      <Sheet
        visible={sheet === "recipients"}
        title="Who gets alerts"
        onClose={() => setSheet(null)}
        busy={busy}
        onConfirm={() =>
          void run(() =>
            saveBusiness({
              notificationSettings: {
                ...notif,
                emailNotifications: notif?.emailNotifications ?? true,
                smsNotifications: notif?.smsNotifications ?? true,
                marketingEmails: notif?.marketingEmails ?? false,
                adminEmailRecipients: list(field("emails")),
                adminSmsRecipients: list(field("phones")),
              },
            }),
          )
        }
      >
        <Section title="Email" footer="Separate addresses with commas.">
          <TextRow first value={field("emails")} onChangeText={setField("emails")} placeholder="you@example.com" multiline />
        </Section>
        <Section title="Text messages" footer="Use full numbers, like +15015551234.">
          <TextRow first value={field("phones")} onChangeText={setField("phones")} placeholder="+15015551234" multiline />
        </Section>
      </Sheet>

      {!business ? (
        <Text className="text-center text-[13px] text-muted-foreground">No business profile yet. Tap the first row to add one.</Text>
      ) : null}
      <View className="h-2" />
    </Screen>
  );
}
