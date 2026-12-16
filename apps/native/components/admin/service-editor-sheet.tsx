import * as React from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { useMutation, useQuery } from "convex/react";
import * as Haptics from "expo-haptics";
import { Plus, X } from "lucide-react-native";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";

import { CheckRow, ChoiceRow, FieldRow, TextRow, ToggleRow } from "@/components/admin/form";
import { Row, Section, useColors } from "@/components/admin/list";
import { Sheet } from "@/components/admin/sheet";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export type ServiceType = "standard" | "addon" | "subscription";
type Role = "core" | "upgrade" | "addon";
type Frequency = "monthly" | "biweekly";

const TYPE_OPTIONS = [
  { key: "standard", label: "Package" },
  { key: "addon", label: "Add-on" },
  { key: "subscription", label: "Plan" },
] as const;

const ROLE_OPTIONS = [
  { key: "core", label: "Core service" },
  { key: "upgrade", label: "Wax/Ceramic upgrade" },
  { key: "addon", label: "Add-on" },
] as const;

type PriceRow = { vehicleTypeId: Id<"vehicleTypes">; name: string; price: string; minutes: string; on: boolean };

const num = (v: string, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Create or edit a service with the same fields as the web editor
 * (apps/web/components/forms/admin/service-editor.tsx): price and time per
 * vehicle type, booking role, rules, features, included services and plans.
 */
export function ServiceEditorSheet({
  visible,
  service,
  initialType = "standard",
  onClose,
}: {
  visible: boolean;
  /** The service to edit; leave out to create one. */
  service?: any | null;
  initialType?: ServiceType;
  onClose: () => void;
}) {
  const colors = useColors();
  const vehicleTypes = useQuery(api.vehicleTypes.list, visible ? {} : "skip");
  const allServices = useQuery(api.services.list, visible ? {} : "skip");
  const categories = useQuery(api.services.listCategories, visible ? {} : "skip");
  const create = useMutation(api.services.create);
  const update = useMutation(api.services.update);
  const remove = useMutation(api.services.deleteService);

  const editing = Boolean(service);
  const [type, setType] = React.useState<ServiceType>(initialType);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [icon, setIcon] = React.useState("");
  const [role, setRole] = React.useState<Role>("core");
  const [categoryId, setCategoryId] = React.useState<string>("none");
  const [duration, setDuration] = React.useState("60");
  const [prices, setPrices] = React.useState<PriceRow[]>([]);
  const [noPetHair, setNoPetHair] = React.useState(false);
  const [noMud, setNoMud] = React.useState(false);
  const [features, setFeatures] = React.useState<string[]>([]);
  const [newFeature, setNewFeature] = React.useState("");
  const [included, setIncluded] = React.useState<string[]>([]);
  const [onWebsite, setOnWebsite] = React.useState(true);
  const [active, setActive] = React.useState(true);
  const [subscribable, setSubscribable] = React.useState(false);
  const [frequencies, setFrequencies] = React.useState<Frequency[]>(["monthly", "biweekly"]);
  const [busy, setBusy] = React.useState(false);

  // Fill the form when it opens.
  React.useEffect(() => {
    if (!visible) return;
    const t: ServiceType = service?.serviceType ?? initialType;
    setType(t);
    setName(service?.name ?? "");
    setDescription(service?.description ?? "");
    setIcon(service?.icon ?? "");
    setRole(service?.bookingRole ?? (t === "addon" ? "addon" : "core"));
    setCategoryId(service?.categoryId ?? "none");
    setDuration(String(service?.duration ?? (t === "addon" ? 0 : 60)));
    setNoPetHair(service?.disallowWhenPetHair ?? false);
    setNoMud(service?.disallowWhenDirtyMud ?? false);
    setFeatures(service?.features ?? []);
    setNewFeature("");
    setIncluded((service?.includedServiceIds ?? []).map(String));
    setOnWebsite(service?.showOnLandingPage ?? true);
    setActive(service?.isActive ?? true);
    setSubscribable(service?.isSubscribable ?? t === "standard");
    setFrequencies(service?.subscriptionFrequencies?.length ? service.subscriptionFrequencies : ["monthly", "biweekly"]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, service?._id]);

  // One price line per active vehicle type, filled from the service's saved prices.
  React.useEffect(() => {
    if (!visible || !vehicleTypes) return;
    const saved = new Map<string, any>((service?.vehiclePrices ?? []).map((p: any) => [String(p.vehicleTypeId), p]));
    setPrices(
      vehicleTypes.map((vt: any) => {
        const p = saved.get(String(vt._id));
        return {
          vehicleTypeId: vt._id,
          name: vt.name,
          price: p ? String(p.price) : "",
          minutes: p ? String(p.duration ?? service?.duration ?? "") : "",
          on: p ? Boolean(p.isAvailable) : !service,
        };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, vehicleTypes, service?._id]);

  const setPrice = (i: number, patch: Partial<PriceRow>) =>
    setPrices((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const typeCategories = (categories ?? []).filter((c: any) => c.type === type);
  const includable = (allServices ?? []).filter((s: any) => s._id !== service?._id && s.isActive);
  const valid =
    name.trim().length > 0 &&
    description.trim().length > 0 &&
    prices.some((p) => p.on && num(p.price) > 0);

  const save = async () => {
    if (!valid) {
      Alert.alert("Almost there", "Add a name, a description, and a price for at least one vehicle type.");
      return;
    }
    const base = num(duration, 0);
    const vehiclePrices = prices
      .filter((p) => p.on || p.price.trim())
      .map((p) => ({
        vehicleTypeId: p.vehicleTypeId,
        vehicleTypeName: p.name,
        price: num(p.price),
        duration: p.minutes.trim() ? num(p.minutes, base) : base,
        isAvailable: p.on,
      }));
    // The web keeps the old small/medium/large fields filled for older screens; do the same.
    const compat = vehiclePrices.find((p) => p.isAvailable && p.price > 0)?.price ?? 0;
    const common = {
      name: name.trim(),
      description: description.trim(),
      vehiclePrices,
      duration: base,
      serviceType: type,
      bookingRole: role,
      isSubscribable: type === "standard" ? subscribable : false,
      subscriptionFrequencies: type === "standard" && subscribable ? frequencies : [],
      disallowWhenPetHair: noPetHair,
      disallowWhenDirtyMud: noMud,
      categoryId: categoryId !== "none" ? (categoryId as Id<"serviceCategories">) : undefined,
      includedServiceIds: included as Id<"services">[],
      features,
      icon: icon.trim() || undefined,
      showOnLandingPage: onWebsite,
    };
    setBusy(true);
    try {
      if (service) {
        await update({
          ...common,
          serviceId: service._id,
          basePriceSmall: service.basePriceSmall ?? compat,
          basePriceMedium: service.basePriceMedium ?? compat,
          basePriceLarge: service.basePriceLarge ?? compat,
          isActive: active,
        });
      } else {
        await create({ ...common, basePriceSmall: compat, basePriceMedium: compat, basePriceLarge: compat });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Couldn't save", err instanceof Error ? err.message.replace(/^.*Error: /, "") : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${service?.name}?`, "It disappears from booking right away. Past appointments keep it.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await remove({ serviceId: service._id });
            onClose();
          } catch (err) {
            Alert.alert("Couldn't delete", err instanceof Error ? err.message : "Please try again.");
          }
        },
      },
    ]);

  const addFeature = () => {
    const f = newFeature.trim();
    if (!f) return;
    setFeatures((list) => [...list, f]);
    setNewFeature("");
  };

  return (
    <Sheet
      visible={visible}
      title={editing ? "Edit service" : "New service"}
      confirmLabel={editing ? "Save" : "Add"}
      onClose={onClose}
      onConfirm={save}
      confirmDisabled={!valid}
      busy={busy}
    >
      {!editing ? (
        <Section>
          <ChoiceRow
            first
            label="What are you adding?"
            options={TYPE_OPTIONS}
            value={type}
            onChange={(t) => {
              setType(t);
              setRole(t === "addon" ? "addon" : "core");
              setSubscribable(t === "standard");
              setCategoryId("none");
            }}
          />
        </Section>
      ) : null}

      <Section title="Details">
        <TextRow first value={name} onChangeText={setName} placeholder="Name, e.g. Full interior detail" accessibilityLabel="Name" />
        <TextRow
          value={description}
          onChangeText={setDescription}
          placeholder="What's included and what the customer can expect"
          accessibilityLabel="Description"
          multiline
        />
        <FieldRow label="Icon" value={icon} onChangeText={setIcon} placeholder="Car" autoCapitalize="words" />
      </Section>

      <Section
        title="Price & time by vehicle"
        footer="Turn off the vehicles this service isn't offered for. Leave minutes blank to use the base time."
      >
        <FieldRow first label="Base time" value={duration} onChangeText={setDuration} keyboardType="number-pad" suffix="min" />
        {prices.map((p, i) => (
          <View key={p.vehicleTypeId} className="border-t border-border/70 px-4 py-3">
            <View className="flex-row items-center justify-between">
              <Text className={cn("text-[16px] font-medium", !p.on && "text-muted-foreground")}>{p.name}</Text>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: p.on }}
                accessibilityLabel={`Offer for ${p.name}`}
                onPress={() => setPrice(i, { on: !p.on })}
                hitSlop={8}
                className={cn("rounded-full px-3 py-1", p.on ? "bg-accent/15" : "bg-secondary")}
              >
                <Text className={cn("text-[13px] font-semibold", p.on ? "text-accent" : "text-muted-foreground")}>
                  {p.on ? "Offered" : "Not offered"}
                </Text>
              </Pressable>
            </View>
            {p.on ? (
              <View className="mt-2.5 flex-row gap-2.5">
                {[
                  { key: "price" as const, prefix: "$", suffix: "", placeholder: "0", kb: "decimal-pad" as const, label: "Price" },
                  { key: "minutes" as const, prefix: "", suffix: "min", placeholder: duration || "60", kb: "number-pad" as const, label: "Minutes" },
                ].map((f) => (
                  <View key={f.key} className="h-11 flex-1 flex-row items-center gap-1 rounded-xl bg-secondary px-3">
                    {f.prefix ? <Text className="text-[16px] text-muted-foreground">{f.prefix}</Text> : null}
                    <TextInput
                      accessibilityLabel={`${p.name} ${f.label}`}
                      value={p[f.key]}
                      onChangeText={(v) => setPrice(i, { [f.key]: v } as Partial<PriceRow>)}
                      placeholder={f.placeholder}
                      placeholderTextColor={colors.mutedForeground}
                      keyboardType={f.kb}
                      className="flex-1 text-[16px]"
                      style={{ color: colors.foreground }}
                    />
                    {f.suffix ? <Text className="text-[14px] text-muted-foreground">{f.suffix}</Text> : null}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </Section>

      <Section title="Booking">
        <ChoiceRow first label="Booking role" options={ROLE_OPTIONS} value={role} onChange={setRole} />
        {typeCategories.length ? (
          <ChoiceRow
            label="Booking category"
            options={[{ key: "none", label: "None" }, ...typeCategories.map((c: any) => ({ key: String(c._id), label: c.name }))]}
            value={categoryId}
            onChange={setCategoryId}
          />
        ) : null}
        <ToggleRow label="Not bookable with pet hair" value={noPetHair} onValueChange={setNoPetHair} />
        <ToggleRow label="Not bookable with heavy mud" value={noMud} onValueChange={setNoMud} />
      </Section>

      {type === "standard" ? (
        <Section title="Maintenance plan" footer="Lets customers sign up for this on a schedule.">
          <ToggleRow first label="Offer as a plan" value={subscribable} onValueChange={setSubscribable} />
          {subscribable
            ? (["monthly", "biweekly"] as const).map((f) => (
                <CheckRow
                  key={f}
                  label={f === "monthly" ? "Monthly" : "Every two weeks"}
                  checked={frequencies.includes(f)}
                  onToggle={() =>
                    setFrequencies((list) => (list.includes(f) ? list.filter((x) => x !== f) : [...list, f]))
                  }
                />
              ))
            : null}
        </Section>
      ) : null}

      <Section title="What customers see">
        {features.map((f, i) => (
          <Row
            key={`${f}-${i}`}
            first={i === 0}
            title={f}
            trailing={
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${f}`} onPress={() => setFeatures((l) => l.filter((_, k) => k !== i))} hitSlop={8}>
                <X size={18} color={colors.mutedForeground} />
              </Pressable>
            }
          />
        ))}
        <View className={cn("flex-row items-center gap-3 px-4 py-2", features.length > 0 && "border-t border-border/70")}>
          <TextInput
            accessibilityLabel="New feature"
            value={newFeature}
            onChangeText={setNewFeature}
            onSubmitEditing={addFeature}
            placeholder="Add a feature, e.g. Steam-cleaned vents"
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="done"
            className="h-10 flex-1 text-[16px]"
            style={{ color: colors.foreground }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Add feature" onPress={addFeature} hitSlop={8}>
            <Plus size={20} color={colors.accent} />
          </Pressable>
        </View>
        <ToggleRow label="Show on the website" value={onWebsite} onValueChange={setOnWebsite} />
        {editing ? <ToggleRow label="Active" detail="Inactive services can't be booked." value={active} onValueChange={setActive} /> : null}
      </Section>

      {role === "core" && includable.length ? (
        <Section title="Included services" footer="Services this one already covers, so customers aren't charged twice.">
          {includable.map((s: any, i: number) => (
            <CheckRow
              key={s._id}
              first={i === 0}
              label={s.name}
              checked={included.includes(String(s._id))}
              onToggle={() =>
                setIncluded((list) =>
                  list.includes(String(s._id)) ? list.filter((x) => x !== String(s._id)) : [...list, String(s._id)],
                )
              }
            />
          ))}
        </Section>
      ) : null}

      {editing ? (
        <Section>
          <Row first title="Delete service" destructive chevron={false} onPress={confirmDelete} />
        </Section>
      ) : null}
    </Sheet>
  );
}
