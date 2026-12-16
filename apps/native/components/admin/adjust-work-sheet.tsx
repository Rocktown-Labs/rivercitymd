import * as React from "react";
import { Alert, Pressable, Switch, TextInput, View } from "react-native";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import {
  getEffectiveServicePricingForVehicle,
  getServiceBookingRole,
  isServiceAvailableForVehicle,
  normalizeServiceType,
} from "@rivercitymd/backend/convex/lib/pricing";
import { CollapsibleSection, Icon, Row, Section, useColors } from "@/components/admin/list";
import { Sheet } from "@/components/admin/sheet";
import { Text } from "@/components/ui/text";
import { formatMoney } from "@/lib/format";

const QUICK_REASONS = [
  "Customer asked on site",
  "More pet hair than expected",
  "Heavier soil than expected",
  "Added a vehicle",
  "Swapped package",
];

type Mark = "added" | "removed" | null;

function formatMinutes(min: number) {
  const sign = min < 0 ? "−" : "+";
  const m = Math.abs(Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${sign}${h ? `${h}h` : ""}${h && r ? " " : ""}${r || !h ? `${r}m` : ""}`;
}

function signedMoney(n: number) {
  return `${n >= 0 ? "+" : "−"}${formatMoney(Math.abs(n))}`;
}

/**
 * On-site work change for one appointment. Shows what is booked now, what is
 * being changed, the live price and time difference, and confirms before it
 * touches the invoice. Same inputs as the web's Adjust work dialog.
 */
export function AdjustWorkSheet({
  visible,
  appointment,
  services,
  onClose,
}: {
  visible: boolean;
  appointment: any;
  services: any[] | undefined;
  onClose: () => void;
}) {
  const colors = useColors();
  const applyWorkAdjustment = useMutation(api.appointments.applyWorkAdjustment);

  const originalServiceIds: Id<"services">[] = appointment?.serviceIds ?? [];
  const originalVehicleIds: Id<"vehicles">[] = appointment?.vehicleIds ?? [];
  const originalPetIds: Id<"vehicles">[] = appointment?.petFeeVehicleIds ?? [];

  const [serviceIds, setServiceIds] = React.useState<Id<"services">[]>([]);
  const [vehicleIds, setVehicleIds] = React.useState<Id<"vehicles">[]>([]);
  const [petIds, setPetIds] = React.useState<Id<"vehicles">[]>([]);
  const [reason, setReason] = React.useState("");
  const [choosingPackage, setChoosingPackage] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Start from what's booked every time the sheet opens.
  React.useEffect(() => {
    if (!visible) return;
    setServiceIds(originalServiceIds);
    setVehicleIds(originalVehicleIds);
    setPetIds(originalPetIds);
    setReason("");
    setChoosingPackage(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const preview = useQuery(
    api.appointments.previewWorkAdjustment,
    visible && appointment && serviceIds.length > 0 && vehicleIds.length > 0
      ? {
          appointmentId: appointment._id,
          vehicleIds,
          serviceIds,
          petFeeVehicleIds: petIds,
          reason: reason.trim() || "Preview",
        }
      : "skip",
  );

  const vehicles: any[] = appointment?.vehicles ?? [];
  const priceVehicle = vehicles.find((v) => vehicleIds.includes(v._id)) ?? vehicles[0];
  const ctx = { vehicleSize: priceVehicle?.size ?? "medium", vehicleTypeId: priceVehicle?.vehicleTypeId };

  // Only what this vehicle can get, plus anything already on the job.
  const active = (services ?? []).filter(
    (s) => originalServiceIds.includes(s._id) || (s.isActive !== false && isServiceAvailableForVehicle(s, ctx)),
  );
  const byRole = (role: string) =>
    active
      .filter((s) => (role === "addon" ? getServiceBookingRole(s) === "addon" : normalizeServiceType(s.serviceType) === "standard" && getServiceBookingRole(s) === role))
      .sort((a, b) => getEffectiveServicePricingForVehicle(a, ctx).price - getEffectiveServicePricingForVehicle(b, ctx).price);
  const packages = byRole("core");
  const upgrades = byRole("upgrade");
  const addons = byRole("addon");
  const packageIds = new Set(packages.map((p) => p._id));
  const currentPackage = packages.find((p) => serviceIds.includes(p._id));

  const markOf = (id: Id<"services">): Mark => {
    const now = serviceIds.includes(id);
    const was = originalServiceIds.includes(id);
    return now && !was ? "added" : !now && was ? "removed" : null;
  };

  const changes = React.useMemo(() => {
    const name = (id: string) => (services ?? []).find((s) => s._id === id)?.name ?? "Service";
    const vname = (id: string) => {
      const v = vehicles.find((x) => x._id === id);
      return v ? `${v.year} ${v.make} ${v.model}` : "Vehicle";
    };
    const list: Array<{ kind: "added" | "removed"; label: string }> = [];
    serviceIds.filter((id) => !originalServiceIds.includes(id)).forEach((id) => list.push({ kind: "added", label: name(id) }));
    originalServiceIds.filter((id) => !serviceIds.includes(id)).forEach((id) => list.push({ kind: "removed", label: name(id) }));
    vehicleIds.filter((id) => !originalVehicleIds.includes(id)).forEach((id) => list.push({ kind: "added", label: vname(id) }));
    originalVehicleIds.filter((id) => !vehicleIds.includes(id)).forEach((id) => list.push({ kind: "removed", label: vname(id) }));
    petIds.filter((id) => !originalPetIds.includes(id)).forEach((id) => list.push({ kind: "added", label: `Pet hair · ${vname(id)}` }));
    originalPetIds.filter((id) => !petIds.includes(id)).forEach((id) => list.push({ kind: "removed", label: `Pet hair · ${vname(id)}` }));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceIds, vehicleIds, petIds, services, appointment]);

  const hasChanges = changes.length > 0;
  const delta = preview?.priceDelta ?? 0;
  const creditBlocked = Boolean(preview?.invoicePaid && delta < 0);

  const toggle = (id: Id<"services">) => {
    void Haptics.selectionAsync();
    setServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const pickPackage = (id: Id<"services">) => {
    void Haptics.selectionAsync();
    setServiceIds((prev) => [...prev.filter((x) => !packageIds.has(x)), id]);
    setChoosingPackage(false);
  };

  const apply = () => {
    // Never confirm without the real numbers in front of the operator.
    if (!hasChanges || !preview) return;
    if (vehicleIds.length === 0 || !currentPackage) {
      Alert.alert("Pick a package", "Keep at least one vehicle and one package on the job.");
      return;
    }
    if (reason.trim().length < 3) {
      Alert.alert("Add a reason", "Tap a quick reason or type one. It shows on the customer's invoice history.");
      return;
    }
    const invoiceLine = preview?.invoicePaid
      ? delta > 0
        ? `The paid invoice stays as is. A new invoice for ${formatMoney(delta)} is sent.`
        : ""
      : "The open invoice is updated to match.";
    Alert.alert(
      "Apply this change?",
      `Total ${formatMoney(preview.oldTotalPrice)} → ${formatMoney(preview.newTotalPrice)} (${signedMoney(delta)}).\n${invoiceLine}`,
      [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Apply",
          onPress: async () => {
            setBusy(true);
            try {
              const result = await applyWorkAdjustment({
                appointmentId: appointment._id,
                vehicleIds,
                serviceIds,
                petFeeVehicleIds: petIds,
                reason: reason.trim(),
              });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              const msg =
                result.invoiceAction === "supplemental_invoice_created"
                  ? `A new invoice for ${formatMoney(delta)} was created for the customer.`
                  : result.invoiceAction === "updated_open_invoice"
                    ? "The invoice now matches the new total."
                    : result.invoiceAction === "manual_credit_required"
                      ? "The invoice was already paid. Refund the difference from Payments."
                      : "Saved.";
              Alert.alert("Work updated", msg);
              onClose();
            } catch (err) {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              const raw = err instanceof Error ? err.message : "";
              Alert.alert("Couldn't apply that", raw.replace(/^.*Uncaught (ConvexError|Error):\s*/s, "").split("\n")[0] || "Try again.");
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const optionRow = (svc: any, i: number, kind: "radio" | "check", onPress: () => void) => {
    const mark = markOf(svc._id);
    const on = serviceIds.includes(svc._id);
    const p = getEffectiveServicePricingForVehicle(svc, ctx);
    return (
      <Row
        key={svc._id}
        first={i === 0}
        title={svc.name}
        subtitle={mark === "added" ? "Adding" : mark === "removed" ? "Removing" : `${p.duration} min`}
        value={`${kind === "check" ? "+" : ""}${formatMoney(p.price)}`}
        chevron={false}
        trailing={
          <View
            className={`ml-1 h-[22px] w-[22px] items-center justify-center border-2 ${kind === "radio" ? "rounded-full" : "rounded-md"}`}
            style={{ borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : "transparent" }}
          >
            {on ? <Icon sf="checkmark" size={12} color="#fff" /> : null}
          </View>
        }
        onPress={onPress}
      />
    );
  };

  return (
    <Sheet
      visible={visible}
      title="Adjust work"
      onClose={onClose}
      onConfirm={apply}
      confirmLabel={hasChanges && !preview ? "Pricing…" : "Apply"}
      confirmDisabled={!hasChanges || !preview || creditBlocked}
      busy={busy}
    >
      {/* Live before → after */}
      <View className="gap-3 rounded-2xl p-4" style={{ backgroundColor: colors.foreground }}>
        <View className="flex-row items-end justify-between">
          <View className="gap-0.5">
            <Text className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>
              {hasChanges ? "New total" : "Current total"}
            </Text>
            <Text className="text-[34px] font-bold tracking-[-0.8px]" style={{ color: "#fff" }}>
              {formatMoney(hasChanges ? preview?.newTotalPrice ?? appointment?.totalPrice : appointment?.totalPrice)}
            </Text>
          </View>
          {hasChanges && preview ? (
            <View className="items-end gap-0.5 pb-1.5">
              <Text className="text-[17px] font-semibold" style={{ color: delta >= 0 ? "#7ee2b8" : "#ffb4a8" }}>
                {signedMoney(delta)}
              </Text>
              <Text className="text-[13px]" style={{ color: "rgba(255,255,255,0.6)" }}>
                {preview.durationDelta ? `${formatMinutes(preview.durationDelta)} on site` : "Same time"}
              </Text>
            </View>
          ) : null}
        </View>
        <Text className="text-[13px] leading-[18px]" style={{ color: "rgba(255,255,255,0.7)" }}>
          {!hasChanges
            ? "Change the package, extras or vehicles below. The price updates as you go."
            : preview?.invoicePaid
              ? delta > 0
                ? `Was ${formatMoney(preview.oldTotalPrice)}. The invoice is paid, so a new one for the difference goes to the customer.`
                : "This lowers a paid invoice. Refund or credit the difference first."
              : `Was ${formatMoney(preview?.oldTotalPrice ?? appointment?.totalPrice)}. The open invoice updates when you apply.`}
        </Text>
      </View>

      {hasChanges ? (
        <Section
          title="Changes"
          action={
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                setServiceIds(originalServiceIds);
                setVehicleIds(originalVehicleIds);
                setPetIds(originalPetIds);
              }}
            >
              <Text className="text-[15px]" style={{ color: colors.accent }}>
                Undo all
              </Text>
            </Pressable>
          }
        >
          {changes.map((c, i) => (
            <Row
              key={`${c.kind}-${c.label}`}
              first={i === 0}
              title={c.label}
              chevron={false}
              leading={
                <Icon
                  sf={c.kind === "added" ? "plus.circle.fill" : "minus.circle.fill"}
                  size={20}
                  color={c.kind === "added" ? "#1f9d63" : "#d14a4a"}
                />
              }
            />
          ))}
        </Section>
      ) : null}

      {vehicles.length ? (
        <Section title="Vehicles">
          {vehicles.map((v, i) => {
            const on = vehicleIds.includes(v._id);
            const pet = petIds.includes(v._id);
            return (
              <View key={v._id}>
                <Row
                  first={i === 0}
                  title={`${v.year} ${v.make} ${v.model}`}
                  subtitle={v.vehicleType?.name ?? v.color ?? undefined}
                  chevron={false}
                  trailing={
                    <Switch
                      value={on}
                      trackColor={{ true: colors.accent }}
                      onValueChange={(next) => {
                        setVehicleIds((prev) => (next ? [...prev, v._id] : prev.filter((x) => x !== v._id)));
                        if (!next) setPetIds((prev) => prev.filter((x) => x !== v._id));
                      }}
                    />
                  }
                />
                {on ? (
                  <Row
                    title="Pet hair"
                    subtitle="Adds the pet hair fee and time"
                    chevron={false}
                    trailing={
                      <Switch
                        value={pet}
                        trackColor={{ true: colors.accent }}
                        onValueChange={(next) =>
                          setPetIds((prev) => (next ? [...prev, v._id] : prev.filter((x) => x !== v._id)))
                        }
                      />
                    }
                  />
                ) : null}
              </View>
            );
          })}
        </Section>
      ) : null}

      {currentPackage && !choosingPackage ? (
        <Section title="Package">
          {optionRow(currentPackage, 0, "radio", () => setChoosingPackage(true))}
          <Row title="Swap package" action="Change" onPress={() => setChoosingPackage(true)} />
        </Section>
      ) : (
        <Section title="Package" footer="One package per job. Pick the one you're doing.">
          {packages.map((svc, i) => optionRow(svc, i, "radio", () => pickPackage(svc._id)))}
        </Section>
      )}

      {upgrades.length ? (
        <CollapsibleSection
          title="Upgrades"
          summary={String(upgrades.filter((s) => serviceIds.includes(s._id)).length || "None")}
          defaultOpen={upgrades.some((s) => serviceIds.includes(s._id))}
        >
          {upgrades.map((svc, i) => optionRow(svc, i, "check", () => toggle(svc._id)))}
        </CollapsibleSection>
      ) : null}

      {addons.length ? (
        <CollapsibleSection
          title="Add-ons"
          summary={String(addons.filter((s) => serviceIds.includes(s._id)).length || "None")}
          defaultOpen={addons.some((s) => serviceIds.includes(s._id))}
        >
          {addons.map((svc, i) => optionRow(svc, i, "check", () => toggle(svc._id)))}
        </CollapsibleSection>
      ) : null}

      {hasChanges ? (
        <Section title="Why" footer="Saved with the change and shown in its history.">
          <View className="flex-row flex-wrap gap-2 px-4 pt-3">
            {QUICK_REASONS.map((r) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="button"
                  onPress={() => setReason(on ? "" : r)}
                  className="rounded-full px-3 py-1.5"
                  style={{ backgroundColor: on ? colors.accent : colors.secondary }}
                >
                  <Text className="text-[14px] font-medium" style={{ color: on ? "#fff" : colors.foreground }}>
                    {r}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel="Reason"
            value={reason}
            onChangeText={setReason}
            placeholder="Or type what changed"
            placeholderTextColor={colors.mutedForeground}
            multiline
            className="min-h-[44px] px-4 py-3 text-[16px]"
            style={{ color: colors.foreground }}
          />
        </Section>
      ) : null}
    </Sheet>
  );
}
