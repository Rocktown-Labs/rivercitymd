import * as React from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useMutation, useQuery } from "convex/react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import type { SFSymbol } from "expo-symbols";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";

import { STATUS_META, StatusLabel } from "@/components/admin/appointment-row";
import { CollapsibleSection, Icon, IconTile, Row, Section, useColors } from "@/components/admin/list";
import { Sheet } from "@/components/admin/sheet";
import { customerHref, useAdminTab } from "@/components/admin/stack";
import { TimeSlotPicker } from "@/components/forms/time-slot-picker";
import { Screen } from "@/components/screen";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  formatPhone,
  formatDay,
  formatDayLong,
  formatDuration,
  formatMoney,
  formatTime,
  vehicleLabel,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type Status = "pending" | "confirmed" | "in_progress" | "completed" | "cancelled";

// The one thing to do next at each stage of a job.
const NEXT_STEP: Partial<Record<string, { to: Status; label: string; sf: SFSymbol }>> = {
  pending: { to: "confirmed", label: "Confirm appointment", sf: "checkmark.circle.fill" },
  confirmed: { to: "in_progress", label: "Start service", sf: "play.fill" },
  rescheduled: { to: "confirmed", label: "Confirm new time", sf: "checkmark.circle.fill" },
  in_progress: { to: "completed", label: "Complete service", sf: "flag.checkered" },
};

function errorText(err: unknown) {
  return err instanceof Error ? err.message.replace(/^.*Uncaught (Convex)?Error: /, "") : "Please try again.";
}

function QuickAction({
  sf,
  label,
  onPress,
  disabled,
}: {
  sf: SFSymbol;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      className={cn("flex-1 items-center gap-1.5 rounded-2xl bg-secondary/70 py-3 active:bg-secondary", disabled && "opacity-40")}
    >
      <Icon sf={sf} size={20} color={colors.accent} />
      <Text className="text-[12px] font-medium" style={{ color: colors.accent }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function AppointmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const appointmentId = id as Id<"appointments">;
  const tab = useAdminTab();
  const colors = useColors();

  const data = useQuery(api.appointments.getByIdWithDetails, id ? { appointmentId } : "skip");
  const allServices = useQuery(api.services.list, {});
  const adjustments = useQuery(api.appointments.listAdjustments, id ? { appointmentId } : "skip");

  const updateStatus = useMutation(api.appointments.updateStatus);
  const reschedule = useMutation(api.appointments.reschedule);
  const updateAppointment = useMutation(api.appointments.update);
  const updateTravelFee = useMutation(api.appointments.updateTravelFee);
  const applyWorkAdjustment = useMutation(api.appointments.applyWorkAdjustment);
  const deleteAppointment = useMutation(api.appointments.deleteAppointment);
  const retryInvoice = useMutation(api.appointments.retryInvoiceGeneration);
  const generatePhotoUploadUrl = useMutation(api.appointments.generateAppointmentPhotoUploadUrl);
  const addAppointmentPhotos = useMutation(api.appointments.addAppointmentPhotos);

  const [busy, setBusy] = React.useState<string | null>(null);
  const [sheet, setSheet] = React.useState<null | "reschedule" | "notes" | "adjust" | "travel">(null);

  // Sheet drafts
  const [newDate, setNewDate] = React.useState("");
  const [newTime, setNewTime] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [locationNotes, setLocationNotes] = React.useState("");
  const [travelFee, setTravelFee] = React.useState("");
  const [adjServiceIds, setAdjServiceIds] = React.useState<Id<"services">[]>([]);
  const [adjReason, setAdjReason] = React.useState("");

  const adjPreview = useQuery(
    api.appointments.previewWorkAdjustment,
    sheet === "adjust" && data && adjServiceIds.length > 0 && data.vehicleIds.length > 0
      ? {
          appointmentId,
          vehicleIds: data.vehicleIds,
          serviceIds: adjServiceIds,
          reason: adjReason.trim() || "Preview",
        }
      : "skip",
  );

  if (data === undefined) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (data === null) {
    return (
      <Screen native>
        <Stack.Screen options={{ title: "Appointment" }} />
        <Section>
          <Row first title="This appointment no longer exists" subtitle="It may have been deleted." />
        </Section>
      </Screen>
    );
  }

  const apt = data;
  const customer = apt.user;
  const phone = customer?.phone;
  const address = [apt.location?.street, apt.location?.city, [apt.location?.state, apt.location?.zip].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const invoice = apt.invoice;
  const next = NEXT_STEP[apt.status];
  const isClosed = apt.status === "completed" || apt.status === "cancelled";
  const serviceById = new Map((apt.services ?? []).map((s: any) => [s._id, s]));
  const vehicleServices: Array<{ vehicle: any; services: any[] }> = (apt.vehicles ?? []).map((vehicle: any) => {
    const mapping = apt.vehicleServices?.find((m: any) => m.vehicleId === vehicle._id);
    const ids = mapping?.serviceIds?.length ? mapping.serviceIds : apt.serviceIds;
    return { vehicle, services: ids.map((sid: string) => serviceById.get(sid)).filter(Boolean) };
  });

  const run = async (key: string, task: () => Promise<unknown>, success?: string) => {
    setBusy(key);
    try {
      await task();
      if (success) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Couldn't save that", errorText(err));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const setStatus = (status: Status) =>
    run("status", () => updateStatus({ appointmentId, status }), "ok");

  const openMaps = () => {
    const q = encodeURIComponent(address);
    void Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${q}` : `geo:0,0?q=${q}`);
  };

  const openSheet = (which: NonNullable<typeof sheet>) => {
    setNewDate(apt.scheduledDate);
    setNewTime(apt.scheduledTime);
    setNotes(apt.notes ?? "");
    setLocationNotes(apt.location?.notes ?? "");
    setTravelFee(String(apt.travelFee ?? 0));
    setAdjServiceIds(apt.serviceIds ?? []);
    setAdjReason("");
    setSheet(which);
  };

  const saveReschedule = async () => {
    const ok = await run("sheet", () => reschedule({ appointmentId, newDate, newTime }), "ok");
    if (ok) setSheet(null);
  };

  const saveNotes = async () => {
    const ok = await run(
      "sheet",
      () =>
        updateAppointment({
          appointmentId,
          userId: apt.userId,
          vehicleIds: apt.vehicleIds,
          serviceIds: apt.serviceIds,
          scheduledDate: apt.scheduledDate,
          scheduledTime: apt.scheduledTime,
          street: apt.location.street,
          city: apt.location.city,
          state: apt.location.state,
          zip: apt.location.zip,
          locationNotes: locationNotes.trim() || undefined,
          notes: notes.trim() || undefined,
          petFeeVehicleIds: apt.petFeeVehicleIds,
          vehicleServices: apt.vehicleServices,
        }),
      "ok",
    );
    if (ok) setSheet(null);
  };

  const saveTravelFee = async () => {
    const fee = Number(travelFee);
    if (!Number.isFinite(fee) || fee < 0) {
      Alert.alert("Enter a travel fee of $0 or more.");
      return;
    }
    const ok = await run("sheet", () => updateTravelFee({ appointmentId, travelFee: fee }), "ok");
    if (ok) setSheet(null);
  };

  const saveAdjustment = async () => {
    if (!adjReason.trim()) {
      Alert.alert("Add a reason", "Say what changed on site, for the customer's invoice.");
      return;
    }
    const ok = await run(
      "sheet",
      () =>
        applyWorkAdjustment({
          appointmentId,
          vehicleIds: apt.vehicleIds,
          serviceIds: adjServiceIds,
          reason: adjReason.trim(),
        }),
      "ok",
    );
    if (ok) setSheet(null);
  };

  const addPhoto = async (stage: "before" | "after") => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photo access needed", "Allow photo access to attach service photos.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await run(
      `photo-${stage}`,
      async () => {
        const contentType = asset.mimeType ?? "image/jpeg";
        const fileName = asset.fileName ?? `photo-${Date.now()}.jpg`;
        const upload = await generatePhotoUploadUrl({ fileName, contentType });
        const res = await FileSystem.uploadAsync(upload.url, asset.uri, {
          httpMethod: "PUT",
          uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          headers: { "Content-Type": contentType },
        });
        if (res.status < 200 || res.status >= 300) throw new Error(`Upload failed (${res.status})`);
        const vehicle = apt.vehicles?.[0];
        await addAppointmentPhotos({
          appointmentId,
          stage,
          photos: [
            {
              key: upload.key,
              fileName,
              contentType,
              sizeBytes: asset.fileSize ?? 0,
              uploadedAt: Date.now(),
              vehicleId: vehicle?._id,
              vehicleLabel: vehicle ? vehicleLabel(vehicle) : undefined,
            },
          ],
        });
      },
      "ok",
    );
  };

  const confirmCancel = () =>
    Alert.alert("Cancel this appointment?", "The customer keeps their booking history. You can't undo this here.", [
      { text: "Keep it", style: "cancel" },
      { text: "Cancel appointment", style: "destructive", onPress: () => void setStatus("cancelled") },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      "Delete this appointment?",
      "It's removed for good. Appointments with paid invoices can't be deleted.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const ok = await run("delete", () => deleteAppointment({ appointmentId }));
            if (ok) router.back();
          },
        },
      ],
    );

  const photos = [...(apt.beforePhotos ?? []), ...(apt.afterPhotos ?? [])].filter((p: any) => p.signedUrl);
  const statusColor = STATUS_META[apt.status]?.color ?? colors.mutedForeground;

  const endTime = (() => {
    const [h, m] = apt.scheduledTime.split(":").map(Number);
    const mins = h * 60 + m + (apt.duration ?? 0);
    return `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  })();
  const balance = invoice?.remainingBalance;
  const billingSummary =
    invoice?.status === "paid"
      ? "Paid"
      : balance !== undefined
        ? `${formatMoney(balance)} due`
        : formatMoney(apt.totalPrice);
  const photoCount = (apt.beforePhotos?.length ?? 0) + (apt.afterPhotos?.length ?? 0);
  const initials = (customer?.name ?? "?")
    .split(/\s+/)
    .map((p: string) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Screen native>
      <Stack.Screen options={{ title: formatDay(apt.scheduledDate) }} />

      {/* Who, when, where and what it's worth — everything needed on the driveway */}
      <View className="gap-4 rounded-3xl bg-card p-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${customer?.name ?? "Customer"}, open customer profile`}
          disabled={!customer}
          onPress={() => customer && router.push(customerHref(tab, customer._id) as any)}
          unstable_pressDelay={0}
          className="-m-2 flex-row items-center gap-3 rounded-2xl p-2 active:bg-secondary"
        >
          <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/15">
            <Text className="text-[17px] font-semibold text-accent">
              {initials}
            </Text>
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[22px] font-bold tracking-[-0.4px]" numberOfLines={1}>
              {customer?.name ?? "Customer"}
            </Text>
            <Text className="text-[14px] font-medium" style={{ color: colors.accent }}>
              View profile
            </Text>
          </View>
          <View className="items-end gap-1">
            <Text className="text-[22px] font-bold tracking-[-0.4px]">{formatMoney(apt.totalPrice)}</Text>
            <StatusLabel status={apt.status} size="md" />
          </View>
        </Pressable>

        <View className="gap-2.5 border-t border-border/70 pt-4">
          <View className="flex-row items-center gap-3">
            <Icon sf="calendar" size={17} color={colors.mutedForeground} />
            <Text className="flex-1 text-[16px] text-foreground">
              {formatDay(apt.scheduledDate)}
              <Text className="text-[16px] text-muted-foreground">
                {"  "}
                {formatTime(apt.scheduledTime)} – {formatTime(endTime)}
              </Text>
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Address ${address}, open directions`}
            disabled={!address}
            onPress={openMaps}
            className="flex-row items-center gap-3 active:opacity-60"
          >
            <Icon sf="mappin.and.ellipse" size={17} color={colors.mutedForeground} />
            <Text className="flex-1 text-[16px] text-foreground" numberOfLines={2}>
              {apt.location?.street || "No address on file"}
              {apt.location?.city ? (
                <Text className="text-[16px] text-muted-foreground">
                  {"  "}
                  {[apt.location.city, apt.location.state].filter(Boolean).join(", ")}
                </Text>
              ) : null}
            </Text>
          </Pressable>
        </View>

        {next ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void setStatus(next.to)}
            disabled={busy !== null}
            unstable_pressDelay={0}
            className="h-[52px] flex-row items-center justify-center gap-2 rounded-2xl active:opacity-80"
            style={{ backgroundColor: STATUS_META[next.to]?.color ?? statusColor }}
          >
            {busy === "status" ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Icon sf={next.sf} size={17} color="#fff" />
                <Text className="text-[17px] font-semibold text-white">{next.label}</Text>
              </>
            )}
          </Pressable>
        ) : null}

        <View className="flex-row gap-2">
          <QuickAction sf="phone.fill" label="Call" disabled={!phone} onPress={() => void Linking.openURL(`tel:${phone}`)} />
          <QuickAction sf="message.fill" label="Text" disabled={!phone} onPress={() => void Linking.openURL(`sms:${phone}`)} />
          <QuickAction sf="car.fill" label="Directions" disabled={!address} onPress={openMaps} />
          <QuickAction
            sf="envelope.fill"
            label="Email"
            disabled={!customer?.email}
            onPress={() => void Linking.openURL(`mailto:${customer?.email}`)}
          />
        </View>
      </View>

      <Section title="The job">
        {vehicleServices.length ? (
          vehicleServices.map(({ vehicle, services }, i) => (
            <Row
              key={vehicle._id}
              first={i === 0}
              title={vehicleLabel(vehicle)}
              subtitle={services.map((s: any) => s.name).join(" · ") || "No services"}
              leading={<IconTile sf="car.fill" tint="#4a5568" />}
              value={vehicle.color || undefined}
            />
          ))
        ) : (
          <Row first title="No vehicles on this appointment" />
        )}
        {!isClosed ? (
          <Row
            title="Adjust work"
            subtitle="Add or remove services found on site"
            leading={<IconTile sf="slider.horizontal.3" tint={colors.accent} />}
            action="Edit"
            onPress={() => openSheet("adjust")}
          />
        ) : null}
      </Section>

      <Section title="Schedule & notes">
        <Row
          first
          title={`${formatDay(apt.scheduledDate)} at ${formatTime(apt.scheduledTime)}`}
          subtitle={`${formatDuration(apt.duration)} on site`}
          leading={<IconTile sf="calendar" tint="#e8710a" />}
          action={isClosed ? undefined : "Reschedule"}
          onPress={isClosed ? undefined : () => openSheet("reschedule")}
        />
        <Row
          title="Notes"
          subtitle={
            [apt.notes, apt.location?.notes && `Location: ${apt.location.notes}`].filter(Boolean).join("\n") ||
            "Gate codes, parking, anything to remember"
          }
          leading={<IconTile sf="note.text" tint="#c9a227" />}
          action={apt.notes || apt.location?.notes ? "Edit" : "Add"}
          onPress={() => openSheet("notes")}
        />
      </Section>

      <CollapsibleSection title="Billing" summary={billingSummary}>
        <Row first title="Total" value={formatMoney(apt.totalPrice)} />
        {apt.travelFee !== undefined ? (
          <Row
            title="Travel fee"
            value={formatMoney(apt.travelFee)}
            action={isClosed ? undefined : "Edit"}
            onPress={isClosed ? undefined : () => openSheet("travel")}
          />
        ) : null}
        {invoice?.depositAmount ? (
          <Row
            title="Deposit"
            value={`${formatMoney(invoice.depositAmount)} · ${invoice.depositPaid ? "Paid" : "Not paid"}`}
          />
        ) : null}
        {balance !== undefined ? <Row title="Balance due" value={formatMoney(balance)} /> : null}
        {invoice ? (
          <Row
            title={`Invoice ${invoice.invoiceNumber}`}
            subtitle={invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
            action={invoice.stripeInvoiceUrl ? "Open" : undefined}
            onPress={invoice.stripeInvoiceUrl ? () => void Linking.openURL(invoice.stripeInvoiceUrl!) : undefined}
          />
        ) : (
          <Row title="No invoice yet" />
        )}
        {invoice?.invoiceGenerationError ? (
          <Row
            title={busy === "retry" ? "Retrying…" : "Stripe invoice failed"}
            subtitle={invoice.invoiceGenerationError}
            action="Retry"
            onPress={() => void run("retry", () => retryInvoice({ invoiceId: invoice._id }), "ok")}
          />
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection title="Photos" summary={photoCount ? `${photoCount}` : "None yet"}>
        {photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 12 }}>
            {photos.map((photo: any) => (
              <Image key={photo.key} source={{ uri: photo.signedUrl }} style={{ width: 88, height: 88, borderRadius: 12 }} />
            ))}
          </ScrollView>
        ) : null}
        <Row
          first={!photos.length}
          title={busy === "photo-before" ? "Uploading…" : "Before photos"}
          value={String(apt.beforePhotos?.length ?? 0)}
          leading={<IconTile sf="camera.fill" tint="#5b6ee1" />}
          action="Add"
          onPress={() => void addPhoto("before")}
        />
        <Row
          title={busy === "photo-after" ? "Uploading…" : "After photos"}
          value={String(apt.afterPhotos?.length ?? 0)}
          leading={<IconTile sf="sparkles" tint="#2f9e5b" />}
          action="Add"
          onPress={() => void addPhoto("after")}
        />
      </CollapsibleSection>

      {adjustments?.length ? (
        <CollapsibleSection title="Work adjustments" summary={String(adjustments.length)}>
          {adjustments.map((a: any, i: number) => (
            <Row
              key={a._id}
              first={i === 0}
              title={a.reason}
              value={`${a.priceDelta >= 0 ? "+" : "−"}${formatMoney(Math.abs(a.priceDelta ?? 0))}`}
            />
          ))}
        </CollapsibleSection>
      ) : null}

      <Section>
        {apt.status !== "cancelled" && apt.status !== "completed" ? (
          <Row first title="Cancel appointment" destructive chevron={false} onPress={confirmCancel} />
        ) : null}
        {apt.status === "cancelled" ? (
          <Row first title="Reopen as pending" chevron={false} onPress={() => void setStatus("pending")} />
        ) : null}
        <Row
          first={apt.status === "completed"}
          title="Delete appointment"
          destructive
          chevron={false}
          onPress={confirmDelete}
        />
      </Section>

      {/* Edit sheets */}
      <Sheet
        visible={sheet === "reschedule"}
        title="Reschedule"
        onClose={() => setSheet(null)}
        onConfirm={saveReschedule}
        confirmDisabled={!newDate || !newTime || (newDate === apt.scheduledDate && newTime === apt.scheduledTime)}
        busy={busy === "sheet"}
      >
        <TimeSlotPicker
          selectedDate={newDate}
          onDateChange={(d) => {
            setNewDate(d);
            setNewTime("");
          }}
          selectedTime={newTime}
          onTimeChange={setNewTime}
          durationMinutes={apt.duration}
          ignoreAppointmentId={appointmentId}
        />
      </Sheet>

      <Sheet visible={sheet === "notes"} title="Notes" onClose={() => setSheet(null)} onConfirm={saveNotes} busy={busy === "sheet"}>
        <Input label="Job notes" value={notes} onChangeText={setNotes} placeholder="Anything to remember for this job" multiline />
        <Input
          label="Location notes"
          value={locationNotes}
          onChangeText={setLocationNotes}
          placeholder="Gate code, parking, or driveway notes"
          multiline
        />
      </Sheet>

      <Sheet
        visible={sheet === "travel"}
        title="Travel fee"
        onClose={() => setSheet(null)}
        onConfirm={saveTravelFee}
        busy={busy === "sheet"}
      >
        <Input label="Travel fee ($)" value={travelFee} onChangeText={setTravelFee} keyboardType="decimal-pad" autoFocus />
        <Text className="px-1 text-[13px] text-muted-foreground">
          Changing the fee updates the appointment total and its invoice.
        </Text>
      </Sheet>

      <Sheet
        visible={sheet === "adjust"}
        title="Adjust work"
        onClose={() => setSheet(null)}
        onConfirm={saveAdjustment}
        confirmLabel="Apply"
        confirmDisabled={adjServiceIds.length === 0}
        busy={busy === "sheet"}
      >
        <Text className="px-1 text-[14px] leading-5 text-muted-foreground">
          Pick what you're actually doing on site. The new price is worked out for this vehicle and the invoice
          is updated.
        </Text>
        <Section title="Services">
          {(allServices ?? [])
            .filter((s: any) => s.isActive !== false)
            .map((svc: any, i: number) => {
              const on = adjServiceIds.includes(svc._id);
              return (
                <Row
                  key={svc._id}
                  first={i === 0}
                  title={svc.name}
                  chevron={false}
                  trailing={on ? <Icon sf="checkmark" size={17} color={colors.accent} /> : undefined}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setAdjServiceIds((prev) => (on ? prev.filter((x) => x !== svc._id) : [...prev, svc._id]));
                  }}
                />
              );
            })}
        </Section>
        {adjPreview ? (
          <Section>
            <Row first title="New total" value={formatMoney(adjPreview.newTotalPrice)} />
            <Row
              title="Change"
              value={`${(adjPreview.priceDelta ?? 0) >= 0 ? "+" : "−"}${formatMoney(Math.abs(adjPreview.priceDelta ?? 0))}`}
            />
          </Section>
        ) : null}
        <Input label="Reason" value={adjReason} onChangeText={setAdjReason} placeholder="e.g. Upgraded to Ultimate Reset on site" />
      </Sheet>
    </Screen>
  );
}
