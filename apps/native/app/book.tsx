import * as React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch as NativeSwitch,
  TextInput,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Doc, Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Check,
  Dog,
  Plus,
  Sparkles,
  Trash2,
  X as XIcon,
} from "lucide-react-native";

import { CollapsibleSection, IconTile, Row, Section, Segmented } from "@/components/admin/list";
import { ToggleRow } from "@/components/admin/form";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import {
  AddressSearch,
  type AddressValue,
  type TravelQuoteValue,
} from "@/components/forms/address-search";
import { VehicleLookup, type VehicleLookupValue } from "@/components/forms/vehicle-lookup";
import { TimeSlotPicker } from "@/components/forms/time-slot-picker";
import { VehicleCategoryPicker, type VehicleCategory } from "@/components/forms/vehicle-category-picker";
import { THEME } from "@/lib/theme";
import { openAuthSession } from "@/lib/browser";
import { useNetworkStatus } from "@/lib/network";

import {
  getEffectiveServicePricingForVehicle,
  getServiceBookingRole,
  inferServiceCategorySlug,
  isServiceAllowedForCondition,
  isServiceAvailableForVehicle,
  normalizeServiceType,
  type VehicleSize,
} from "@rivercitymd/backend/convex/lib/pricing";

const PACKAGE_CATEGORY_ORDER = ["full-detail", "interior", "exterior"] as const;
const PACKAGE_CATEGORY_LABELS: Record<(typeof PACKAGE_CATEGORY_ORDER)[number], string> = {
  "full-detail": "Full Detail Packages",
  interior: "Interior Only Packages",
  exterior: "Exterior Only Packages",
};

const ADDON_CATEGORY_ORDER = ["interior", "exterior"] as const;
const ADDON_CATEGORY_LABELS: Record<(typeof ADDON_CATEGORY_ORDER)[number], string> = {
  interior: "Interior Add-ons",
  exterior: "Exterior Add-ons",
};

function getPackageCategorySlug(service: any): (typeof PACKAGE_CATEGORY_ORDER)[number] {
  const slug = service.categorySlug || inferServiceCategorySlug(service);
  if (slug === "full-detail" || slug === "interior" || slug === "exterior") {
    return slug;
  }
  return "full-detail";
}

function getAddonCategorySlug(service: any): (typeof ADDON_CATEGORY_ORDER)[number] {
  const slug = service.categorySlug || inferServiceCategorySlug(service);
  return slug === "interior" ? "interior" : "exterior";
}

function formatTime12h(timeStr: string) {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":");
  const hourNum = parseInt(h, 10);
  if (isNaN(hourNum)) return timeStr;
  const ampm = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 || 12;
  return `${hour12}:${m || "00"} ${ampm}`;
}

interface VehicleSelection {
  key: string;
  existingId?: Id<"vehicles">;
  label: string;
  vehicleTypeId?: Id<"vehicleTypes">;
  vehicleTypeName?: string;
  size: "small" | "medium" | "large";
  hasPet: boolean;
  hasHeavySoil: boolean;
  details?: VehicleLookupValue;
}

/** Turn on once Stripe Tax is enabled for bookings (the amount is worked out at checkout). */
const SALES_TAX_ENABLED = process.env.EXPO_PUBLIC_SALES_TAX_ENABLED === "true";

/** "$125" for whole dollars, "$89.50" otherwise. */
function money(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

function OptionRow({
  title,
  description,
  minutes,
  price,
  selected,
  kind,
  first,
  onPress,
}: {
  title: string;
  description?: string;
  minutes?: number;
  price: string;
  selected: boolean;
  kind: "radio" | "check";
  first?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={kind === "radio" ? "radio" : "checkbox"}
      accessibilityState={{ checked: selected }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className="px-4 active:bg-secondary/60"
    >
      <View className={`flex-row items-start gap-3 py-3.5 ${first ? "" : "border-t border-border/70"}`}>
        <View className="flex-1 gap-1">
          <View className="flex-row items-baseline justify-between gap-3">
            <Text className="flex-1 text-[16px] font-semibold text-foreground">{title}</Text>
            <Text className={`text-[16px] font-semibold ${selected ? "text-accent" : "text-foreground"}`}>{price}</Text>
          </View>
          {minutes ? <Text className="text-[13px] text-muted-foreground">About {formatDuration(minutes)}</Text> : null}
          {description ? (
            <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={selected ? undefined : 2}>
              {description}
            </Text>
          ) : null}
        </View>
        <View
          className={`mt-0.5 h-[22px] w-[22px] items-center justify-center border-2 ${kind === "radio" ? "rounded-full" : "rounded-md"}`}
          style={{
            borderColor: selected ? THEME.light.accent : THEME.light.border,
            backgroundColor: selected ? THEME.light.accent : "transparent",
          }}
        >
          {selected ? <Check size={13} color="#fff" strokeWidth={3} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

function ReceiptLine({
  label,
  value,
  first,
  strong,
  positive,
  muted,
}: {
  label: string;
  value: string;
  first?: boolean;
  strong?: boolean;
  positive?: boolean;
  muted?: boolean;
}) {
  return (
    <View className="px-4">
      <View className={`flex-row items-center justify-between py-3 ${first ? "" : "border-t border-border/70"}`}>
        <Text className={strong ? "text-[17px] font-semibold text-foreground" : "text-[15px] text-muted-foreground"}>{label}</Text>
        <Text
          className={
            strong
              ? "text-[20px] font-bold tracking-[-0.3px] text-foreground"
              : positive
                ? "text-[15px] font-medium text-emerald-600"
                : muted
                  ? "text-[14px] text-muted-foreground"
                  : "text-[15px] font-medium text-foreground"
          }
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

function CodeField({
  placeholder,
  value,
  onChangeText,
  onApply,
  checking,
  note,
  first,
  keyboardType,
}: {
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  onApply?: () => void;
  checking?: boolean;
  note?: { ok: boolean; text: string };
  first?: boolean;
  keyboardType?: "number-pad";
}) {
  return (
    <View className="px-4">
      <View className={`gap-1 py-2.5 ${first ? "" : "border-t border-border/70"}`}>
        <View className="flex-row items-center gap-3">
          <TextInput
            accessibilityLabel={placeholder}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={THEME.light.mutedForeground}
            autoCapitalize="characters"
            autoCorrect={false}
            keyboardType={keyboardType}
            className="h-10 flex-1 text-[16px]"
            style={{ color: THEME.light.foreground }}
          />
          {onApply ? (
            <Pressable accessibilityRole="button" onPress={onApply} disabled={checking || !value.trim()} hitSlop={8}>
              {checking ? (
                <ActivityIndicator size="small" color={THEME.light.accent} />
              ) : (
                <Text className="text-[15px] font-semibold" style={{ color: value.trim() ? THEME.light.accent : THEME.light.mutedForeground }}>
                  Apply
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
        {note ? <Text className={`text-[13px] ${note.ok ? "text-emerald-600" : "text-destructive"}`}>{note.text}</Text> : null}
      </View>
    </View>
  );
}

// Order matters: the car and the detail set how long the job runs, and the
// open times depend on that length, so the time is picked after them.
const STEP_WHERE = 1;
const STEP_CAR = 2;
const STEP_DETAIL = 3;
const STEP_WHEN = 4;
const STEP_REVIEW = 5;

export default function BookScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const { isOnline } = useNetworkStatus();
  const myVehicles = useQuery(
    api.vehicles.getByUser,
    currentUser ? { userId: currentUser._id } : "skip",
  );
  const allServices = useQuery(api.services.list);
  const depositSettings = useQuery(api.depositSettings.get);
  const petFeeSettings = useQuery(api.petFeeSettings.get);

  const updateVehicle = useMutation(api.vehicles.updateVehicle);
  const [savingCategoryId, setSavingCategoryId] = React.useState<string | null>(
    null,
  );
  const assignSavedVehicleCategory = async (
    id: Id<"vehicles">,
    type: VehicleCategory | undefined,
  ) => {
    if (!type) return;
    setSavingCategoryId(id);
    try {
      await updateVehicle({
        id,
        vehicleTypeId: type._id,
        classification: {
          source: "manual",
          confidence: "high",
          rawCategory: "Customer category confirmation in mobile booking",
          needsAdminReview: false,
        },
      });
      setSelectedVehicles((previous) =>
        previous.map((vehicle) =>
          vehicle.existingId === id
            ? {
                ...vehicle,
                vehicleTypeId: type._id,
                vehicleTypeName: type.name,
                size: type.legacySize,
              }
            : vehicle,
        ),
      );
    } catch (error) {
      Alert.alert(
        "Could not save category",
        error instanceof Error ? error.message : "Try again before continuing.",
      );
    } finally {
      setSavingCategoryId(null);
    }
  };
  const createOrUpdateDraft = useAction(api.bookingDrafts.createOrUpdate);
  const createBookingCheckout = useAction(api.payments.createBookingCheckout);
  const confirmBookingCheckout = useAction(api.payments.confirmBookingCheckout);
  const validateBookingPromoCode = useAction(
    api.payments.validateBookingPromoCode,
  );
  const validateGiftCard = useAction(api.giftCards.validateForBooking);
  const saveOutOfAreaRequest = useMutation(
    api.bookingDrafts.saveOutOfAreaRequest,
  );
  const createBeforePhotoUploadUrl = useMutation(
    api.bookingDrafts.createBeforePhotoUploadUrl,
  );
  const [isSubmittingOutOfArea, setIsSubmittingOutOfArea] = React.useState(false);
  const [outOfAreaSubmitted, setOutOfAreaSubmitted] = React.useState(false);
  const [beforePhotos, setBeforePhotos] = React.useState<
    Array<{ key: string; fileName: string; contentType: string; sizeBytes: number }>
  >([]);
  const [isUploadingBeforePhoto, setIsUploadingBeforePhoto] = React.useState(false);

  const handleUploadBeforePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission required",
        "Allow photo library access to attach a before photo.",
      );
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    const fileName = asset.fileName || `before-${Date.now()}.jpg`;
    const contentType = asset.mimeType || "image/jpeg";
    setIsUploadingBeforePhoto(true);
    try {
      const { key, url } = await createBeforePhotoUploadUrl({
        fileName,
        contentType,
      });
      const res = await fetch(asset.uri);
      const blob = await res.blob();
      const put = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: blob,
      });
      if (!put.ok) throw new Error("Upload failed.");
      setBeforePhotos((prev) => [
        ...prev,
        { key, fileName, contentType, sizeBytes: blob.size || asset.fileSize || 0 },
      ]);
    } catch (err) {
      Alert.alert(
        "Photo upload failed",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsUploadingBeforePhoto(false);
    }
  };

  const handleSubmitOutOfArea = async () => {
    if (!currentUser) {
      Alert.alert("Sign in required", "Sign in to submit an out-of-area request.");
      return;
    }
    setIsSubmittingOutOfArea(true);
    try {
      await saveOutOfAreaRequest({
        name: currentUser.name || "Customer",
        email: currentUser.email || "",
        phone: currentUser.phone || "",
        smsOptIn,
        address: {
          street: address.street.trim(),
          city: address.city.trim(),
          state: address.state.trim().toUpperCase(),
          zip: address.zip.trim(),
          notes: address.notes?.trim() || undefined,
        },
        estimatedDistanceMiles: travelQuote?.distanceMiles,
        estimatedTravelFee: travelQuote?.fee,
      });
      setOutOfAreaSubmitted(true);
      Alert.alert(
        "Request submitted",
        "Our team will review your address and reach out with availability.",
      );
    } catch (err) {
      Alert.alert(
        "Could not submit request",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsSubmittingOutOfArea(false);
    }
  };

  const [step, setStep] = React.useState<1 | 2 | 3 | 4 | 5>(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Step 1: Location & Travel
  const [address, setAddress] = React.useState<AddressValue>({
    street: currentUser?.address?.street || "",
    city: currentUser?.address?.city || "",
    state: currentUser?.address?.state || "AR",
    zip: currentUser?.address?.zip || "",
  });
  const [travelQuote, setTravelQuote] = React.useState<TravelQuoteValue | null>(null);

  // Step 2: Date & Time
  const [scheduledDate, setScheduledDate] = React.useState<string>("");
  const [scheduledTime, setScheduledTime] = React.useState<string>("");

  // Step 3: Vehicles & Condition
  const [selectedVehicles, setSelectedVehicles] = React.useState<VehicleSelection[]>([]);
  const [adHocVehicles, setAdHocVehicles] = React.useState<
    Array<VehicleLookupValue & { hasPet?: boolean; hasHeavySoil?: boolean }>
  >([]);

  // Dynamic Pet Fee helper from DB
  const getPetFeeForVehicle = React.useCallback(
    (size: "small" | "medium" | "large") => {
      if (petFeeSettings?.isActive === false) return 0;
      if (size === "small") return petFeeSettings?.basePriceSmall ?? petFeeSettings?.basePriceMedium ?? 40;
      if (size === "large") return petFeeSettings?.basePriceLarge ?? petFeeSettings?.basePriceMedium ?? 40;
      return petFeeSettings?.basePriceMedium ?? 40;
    },
    [petFeeSettings],
  );

  // Step 4: Services selected per vehicle: Record<vehicleKey, serviceId[]>
  const [vehicleServices, setVehicleServices] = React.useState<Record<string, string[]>>({});

  // Per car: true while the package list is open. It folds to the pick once chosen.
  const [choosingPackage, setChoosingPackage] = React.useState<Record<string, boolean>>({});
  const [paymentOption, setPaymentOption] = React.useState<"deposit" | "full" | "in_person">("deposit");
  const [smsOptIn, setSmsOptIn] = React.useState(
    currentUser?.notificationPreferences?.operationalSmsConsent?.optedIn ?? false,
  );
  const [marketingEmails, setMarketingEmails] = React.useState(
    currentUser?.notificationPreferences?.marketingEmails ?? false,
  );
  const [promoCodeInput, setPromoCodeInput] = React.useState("");
  const [appliedCoupon, setAppliedCoupon] = React.useState<{
    code: string;
    discountType: "percent" | "amount";
    discountValue: number;
    discountAmount: number;
  } | null>(null);
  const [promoStatus, setPromoStatus] = React.useState<
    "idle" | "checking" | "valid" | "invalid"
  >("idle");
  const [promoError, setPromoError] = React.useState<string | null>(null);
  const [giftCardCodeInput, setGiftCardCodeInput] = React.useState("");
  const [giftCardPin, setGiftCardPin] = React.useState("");
  const [giftCardNeedsPin, setGiftCardNeedsPin] = React.useState(false);
  const [giftCardStatus, setGiftCardStatus] = React.useState<
    "idle" | "checking" | "valid" | "invalid"
  >("idle");
  const [giftCardError, setGiftCardError] = React.useState<string | null>(null);
  const [appliedGiftCard, setAppliedGiftCard] = React.useState<{
    giftCardId: string;
    code: string;
    codeLast4: string;
    balance: number;
    appliedAmount: number;
    requiresPin: boolean;
  } | null>(null);

  React.useEffect(() => {
    const optedIn =
      currentUser?.notificationPreferences?.operationalSmsConsent?.optedIn;
    if (optedIn !== undefined) {
      setSmsOptIn(optedIn);
    }
  }, [currentUser?.notificationPreferences?.operationalSmsConsent?.optedIn]);

  React.useEffect(() => {
    const optedIn = currentUser?.notificationPreferences?.marketingEmails;
    if (optedIn !== undefined) {
      setMarketingEmails(optedIn);
    }
  }, [currentUser?.notificationPreferences?.marketingEmails]);

  const scrollRef = React.useRef<ScrollView>(null);

  // Auto-scroll to top whenever step changes
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // Initialize selected vehicles when user profile / garage loads
  React.useEffect(() => {
    if (myVehicles && myVehicles.length > 0 && selectedVehicles.length === 0 && adHocVehicles.length === 0) {
      const initial: VehicleSelection = {
        key: `existing-${myVehicles[0]._id}`,
        existingId: myVehicles[0]._id,
        label: `${myVehicles[0].year} ${myVehicles[0].make} ${myVehicles[0].model}`,
        vehicleTypeId: myVehicles[0].vehicleTypeId,
        vehicleTypeName: myVehicles[0].vehicleType?.name,
        size: myVehicles[0].size || "medium",
        hasPet: false,
        hasHeavySoil: false,
      };
      setSelectedVehicles([initial]);
    }
  }, [myVehicles]);

  // A first-time customer has no saved cars: open the "add a car" form for them.
  React.useEffect(() => {
    if (step === STEP_CAR && myVehicles && myVehicles.length === 0 && adHocVehicles.length === 0) {
      setAdHocVehicles([{ year: "", make: "", model: "", size: "medium", hasPet: false, hasHeavySoil: false }]);
    }
  }, [step, myVehicles, adHocVehicles.length]);

  // Combine saved vehicles + ad-hoc vehicles into final target vehicle list
  const targetVehicles: VehicleSelection[] = React.useMemo(() => {
    const list: VehicleSelection[] = [...selectedVehicles];

    adHocVehicles.forEach((adhoc, idx) => {
      if (adhoc.year && adhoc.make && adhoc.model) {
        list.push({
          key: `adhoc-${idx}`,
          label: `${adhoc.year} ${adhoc.make} ${adhoc.model}`,
          vehicleTypeId: adhoc.vehicleTypeId as Id<"vehicleTypes"> | undefined,
          vehicleTypeName: adhoc.vehicleTypeName,
          size: adhoc.size || "medium",
          hasPet: Boolean(adhoc.hasPet),
          hasHeavySoil: Boolean(adhoc.hasHeavySoil),
          details: adhoc,
        });
      }
    });

    return list;
  }, [selectedVehicles, adHocVehicles]);

  const maintenancePlan = React.useMemo(() => {
    return (
      (allServices ?? []).find(
        (service) =>
          service.isActive &&
          service.serviceType === "subscription" &&
          (service.includedServiceIds?.length ?? 0) > 0 &&
          (service.subscriptionFrequencies?.length ?? 0) > 0,
      ) ?? null
    );
  }, [allServices]);
  const maintenancePlanIncludedServiceIds =
    maintenancePlan?.includedServiceIds ?? [];
  const maintenanceIncludedServiceNames = maintenancePlanIncludedServiceIds
    .map((id) => (allServices ?? []).find((service) => service._id === id)?.name)
    .filter(Boolean)
    .join(", ");
  const availableFrequencies = maintenancePlan?.subscriptionFrequencies ?? [];
  const [subscriptionSelections, setSubscriptionSelections] = React.useState<
    Record<string, boolean>
  >({});
  const [subscriptionFrequency, setSubscriptionFrequency] = React.useState<
    "monthly" | "biweekly"
  >("monthly");
  const effectiveSubscriptionFrequency = availableFrequencies.includes(
    subscriptionFrequency,
  )
    ? subscriptionFrequency
    : (availableFrequencies[0] ?? "monthly");

  const maintenanceEligibleVehicles = React.useMemo(() => {
    if (!maintenancePlan || maintenancePlanIncludedServiceIds.length === 0) {
      return [];
    }

    return targetVehicles
      .map((vehicle, index) => {
        const selectedIds = vehicleServices[vehicle.key] || [];
        const selectedServices = (allServices ?? []).filter((service) =>
          selectedIds.includes(service._id),
        );
        const hasAllIncluded = maintenancePlanIncludedServiceIds.every((id) =>
          selectedIds.includes(id),
        );
        const hasOtherCoreOrUpgrade = selectedServices.some(
          (service) =>
            !maintenancePlanIncludedServiceIds.includes(service._id) &&
            service.serviceType !== "addon" &&
            service.bookingRole !== "addon",
        );
        const context = {
          vehicleSize: vehicle.size,
          vehicleTypeId: vehicle.vehicleTypeId ?? null,
        };
        const planPricing = getEffectiveServicePricingForVehicle(
          maintenancePlan,
          context,
        );
        const includedService = selectedServices.find((service) =>
          maintenancePlanIncludedServiceIds.includes(service._id),
        );
        const includedPricing = includedService
          ? getEffectiveServicePricingForVehicle(includedService, context)
          : null;

        return {
          index,
          vehicle,
          eligible:
            hasAllIncluded &&
            !hasOtherCoreOrUpgrade &&
            planPricing.isAvailable &&
            planPricing.price > 0,
          planPrice: planPricing.price,
          savings: Math.max(
            0,
            (includedPricing?.price ?? 0) - planPricing.price,
          ),
        };
      })
      .filter((candidate) => candidate.eligible);
  }, [
    maintenancePlan,
    maintenancePlanIncludedServiceIds,
    targetVehicles,
    vehicleServices,
    allServices,
  ]);

  const enrolledMaintenanceVehicles = maintenanceEligibleVehicles.filter(
    (candidate) => subscriptionSelections[candidate.vehicle.key],
  );
  const maintenanceSelected = enrolledMaintenanceVehicles.length > 0;
  const maintenanceTotalPerCycle =
    enrolledMaintenanceVehicles.reduce(
      (sum, candidate) => sum + candidate.planPrice,
      0,
    ) +
    enrolledMaintenanceVehicles.reduce(
      (sum, candidate) =>
        sum +
        (candidate.vehicle.hasPet
          ? getPetFeeForVehicle(candidate.vehicle.size)
          : 0),
      0,
    ) +
    (maintenanceSelected ? travelQuote?.fee ?? 0 : 0);

  // Helper to toggle vehicle selection from saved garage
  const toggleSavedVehicle = (v: Doc<"vehicles"> & { vehicleType?: Doc<"vehicleTypes"> | null }) => {
    const key = `existing-${v._id}`;
    const exists = selectedVehicles.some((item) => item.key === key);
    if (exists) {
      setSelectedVehicles((prev) => prev.filter((item) => item.key !== key));
      setVehicleServices((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } else {
      const added: VehicleSelection = {
        key,
        existingId: v._id,
        label: `${v.year} ${v.make} ${v.model}`,
        vehicleTypeId: v.vehicleTypeId,
        vehicleTypeName: v.vehicleType?.name,
        size: v.size || "medium",
        hasPet: false,
        hasHeavySoil: false,
      };
      setSelectedVehicles((prev) => [...prev, added]);
    }
  };

  const updateVehicleCondition = (key: string, patch: Partial<VehicleSelection>) => {
    setSelectedVehicles((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  const handleSelectPackage = (vehicleKey: string, serviceId: string, coreIds: Set<string>) => {
    const existing = vehicleServices[vehicleKey] || [];
    const nonCore = existing.filter((id) => !coreIds.has(id));
    setVehicleServices({
      ...vehicleServices,
      [vehicleKey]: [...nonCore, serviceId],
    });
  };

  const handleToggleAddon = (vehicleKey: string, serviceId: string) => {
    const existing = vehicleServices[vehicleKey] || [];
    const hasIt = existing.includes(serviceId);
    const next = hasIt ? existing.filter((id) => id !== serviceId) : [...existing, serviceId];
    setVehicleServices({
      ...vehicleServices,
      [vehicleKey]: next,
    });
  };

  // Duration & Pricing Calculations
  const { totalServicePrice, totalDurationMinutes, petFeeTotal, grandTotal, depositTotal, dueNow } =
    React.useMemo(() => {
      let serviceSubtotal = 0;
      let duration = 0;
      let petFees = 0;
      const enrolledKeys = new Set(
        enrolledMaintenanceVehicles.map(
          (candidate) => candidate.vehicle.key,
        ),
      );

      targetVehicles.forEach((v) => {
        const sIds = vehicleServices[v.key] || [];
        const pricingCtx = { vehicleSize: v.size, vehicleTypeId: v.vehicleTypeId };
        const isEnrolled = enrolledKeys.has(v.key);

        sIds.forEach((sid) => {
          const s = allServices?.find((x: Doc<"services">) => x._id === sid);
          if (s) {
            if (
              isEnrolled &&
              maintenancePlanIncludedServiceIds.includes(
                sid as Id<"services">,
              )
            ) {
              return;
            }
            const pricing = getEffectiveServicePricingForVehicle(s, pricingCtx);
            serviceSubtotal += pricing.price;
            duration += pricing.duration;
          }
        });

        if (isEnrolled) {
          const candidate = maintenanceEligibleVehicles.find(
            (item) => item.vehicle.key === v.key,
          );
          if (candidate) {
            serviceSubtotal += candidate.planPrice;
            duration += maintenancePlan?.duration ?? 0;
          }
        }

        if (v.hasPet && petFeeSettings?.isActive !== false) {
          const fee = getPetFeeForVehicle(v.size);
          petFees += fee;
          duration += petFeeSettings?.timeAddMinutes ?? 30;
        }
      });

      const travelFee = travelQuote?.fee ?? 0;
      const travelBuffer = travelQuote?.bufferMinutes ?? 0;
      const total = serviceSubtotal + petFees + travelFee;
      const depositPerVehicle = depositSettings?.amountPerVehicle ?? 50;
      const calculatedDeposit = maintenanceSelected
        ? 0
        : Math.min(depositPerVehicle * Math.max(1, targetVehicles.length), total);
      const due =
        maintenanceSelected || paymentOption === "full"
          ? total
          : calculatedDeposit;

      return {
        totalServicePrice: serviceSubtotal,
        totalDurationMinutes: duration + travelBuffer,
        petFeeTotal: petFees,
        grandTotal: total,
        depositTotal: calculatedDeposit,
        dueNow: due,
      };
    }, [
      targetVehicles,
      vehicleServices,
      allServices,
      travelQuote,
      depositSettings,
      petFeeSettings,
      paymentOption,
      getPetFeeForVehicle,
      enrolledMaintenanceVehicles,
      maintenanceEligibleVehicles,
      maintenancePlan,
      maintenancePlanIncludedServiceIds,
      maintenanceSelected,
    ]);

  React.useEffect(() => {
    if (maintenanceSelected) {
      setPaymentOption("full");
    }
  }, [maintenanceSelected]);

  const discountAmount = appliedCoupon?.discountAmount ?? 0;
  const finalTotal = Math.max(0, grandTotal - discountAmount);
  // A gift card pays toward what is charged today, so it is capped at that
  // amount (the backend does the same in createBookingCheckout).
  const dueTodayBeforeGift =
    maintenanceSelected || paymentOption === "full" ? finalTotal : Math.min(depositTotal, finalTotal);
  const giftCardToday = Math.min(appliedGiftCard?.appliedAmount ?? 0, dueTodayBeforeGift);
  const chargeToday = Math.max(0, Math.round((dueTodayBeforeGift - giftCardToday) * 100) / 100);

  React.useEffect(() => {
    setAppliedCoupon(null);
    setPromoStatus("idle");
    setPromoError(null);
    setAppliedGiftCard(null);
    setGiftCardStatus("idle");
    setGiftCardError(null);
  }, [grandTotal]);

  // The gift card was checked against today's amount; re-check if that changes.
  React.useEffect(() => {
    setAppliedGiftCard(null);
    setGiftCardStatus("idle");
  }, [paymentOption]);

  const handleApplyGiftCard = async () => {
    const code = giftCardCodeInput.trim();
    if (!code) return;
    setGiftCardStatus("checking");
    setGiftCardError(null);
    try {
      const result = await validateGiftCard({
        code,
        pin: giftCardPin.trim() || undefined,
        orderAmount: dueTodayBeforeGift,
      });
      if (result.requiresPin && !giftCardPin.trim()) {
        setGiftCardNeedsPin(true);
        setGiftCardStatus("idle");
        setGiftCardError("Enter the 4-digit PIN for this gift card.");
        return;
      }
      setGiftCardNeedsPin(result.requiresPin);
      setAppliedGiftCard({
        giftCardId: result.giftCardId,
        code,
        codeLast4: result.codeLast4,
        balance: result.balance,
        appliedAmount: result.appliedAmount,
        requiresPin: result.requiresPin,
      });
      setGiftCardStatus("valid");
    } catch (err) {
      setAppliedGiftCard(null);
      setGiftCardStatus("invalid");
      setGiftCardError(
        err instanceof Error ? err.message : "Could not validate that gift card.",
      );
    }
  };

  const handleApplyPromoCode = async () => {
    const code = promoCodeInput.trim();
    if (!code) return;
    setPromoStatus("checking");
    setPromoError(null);
    try {
      const result = await validateBookingPromoCode({
        code,
        orderTotal: grandTotal,
      });
      setAppliedCoupon(result);
      setPromoStatus("valid");
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      );
    } catch (error) {
      setAppliedCoupon(null);
      setPromoStatus("invalid");
      setPromoError(
        error instanceof Error ? error.message : "That promo code is not valid.",
      );
    }
  };

  const canProceedToNext = () => {
    if (step === STEP_WHERE) {
      return Boolean(address.street.trim() && address.city.trim() && address.state.trim());
    }
    if (step === STEP_WHEN) {
      return Boolean(scheduledDate && scheduledTime);
    }
    if (step === STEP_CAR) {
      return targetVehicles.length > 0 && targetVehicles.every((vehicle) => Boolean(vehicle.vehicleTypeId));
    }
    if (step === STEP_DETAIL) {
      // Must have a core package selected for each vehicle
      return targetVehicles.every((v) => {
        const ids = vehicleServices[v.key] || [];
        const pricingCtx = { vehicleSize: v.size, vehicleTypeId: v.vehicleTypeId };
        const availableCoreIds = new Set(
          (allServices || [])
            .filter(
              (s) =>
                s.isActive !== false &&
                normalizeServiceType(s.serviceType) === "standard" &&
                getServiceBookingRole(s) === "core" &&
                isServiceAvailableForVehicle(s, pricingCtx),
            )
            .map((s) => String(s._id)),
        );
        return ids.some((id) => availableCoreIds.has(String(id)));
      });
    }
    return true;
  };

  const handleNext = () => {
    setError(null);
    if (!canProceedToNext()) {
      if (step === STEP_WHERE) setError("Please enter your complete service address.");
      if (step === STEP_WHEN) setError("Please select an available date and arrival window.");
      if (step === STEP_CAR) setError("Select or add a vehicle and choose its category for accurate pricing.");
      if (step === STEP_DETAIL) setError("Please select a base detailing package for each vehicle.");
      return;
    }
    setStep((prev) => Math.min(5, prev + 1) as any);
  };

  const handleSubmitBooking = async () => {
    if (!currentUser) return;
    if (!isOnline) {
      Alert.alert(
        "You're offline",
        "Reconnect to the internet to finish your booking.",
      );
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      const existingVehicleIds = targetVehicles
        .map((v) => v.existingId)
        .filter(Boolean) as Id<"vehicles">[];

      const newVehiclesList = targetVehicles
        .filter((v) => !v.existingId && v.details)
        .map((v) => ({
          year: Number(v.details!.year),
          make: v.details!.make,
          model: v.details!.model,
          color: v.details!.color,
          size: v.size,
          vehicleTypeId: v.vehicleTypeId,
          classification: v.details!.classification,
        }));

      const existingVehicleServices = existingVehicleIds.map((id) => {
        const key = `existing-${id}`;
        return {
          vehicleId: id,
          serviceIds: (vehicleServices[key] || []) as Id<"services">[],
        };
      });

      const petFeeIds = targetVehicles
        .filter((v) => v.existingId && v.hasPet)
        .map((v) => v.existingId!) as Id<"vehicles">[];

      const allServiceIds = Array.from(
        new Set(Object.values(vehicleServices).flat()),
      ) as Id<"services">[];

      const { draftId, resumeToken } = await createOrUpdateDraft({
        name: currentUser.name || "Customer",
        email: currentUser.email || "",
        phone: currentUser.phone || "",
        smsOptIn,
        marketingEmails,
        address: {
          street: address.street.trim(),
          city: address.city.trim(),
          state: address.state.trim().toUpperCase(),
          zip: address.zip.trim(),
          notes: address.notes?.trim() || undefined,
        },
        existingVehicleIds,
        existingVehicleServices:
          existingVehicleServices.length > 0 ? existingVehicleServices : undefined,
        vehicles: newVehiclesList.length > 0 ? newVehiclesList : undefined,
        petFeeExistingVehicleIds: petFeeIds,
        serviceIds: allServiceIds,
        scheduledDate,
        scheduledTime,
        paymentOption: maintenanceSelected ? "full" : paymentOption,
        subscriptionIntent:
          maintenanceSelected && maintenancePlan
            ? {
                planServiceId: maintenancePlan._id,
                frequency: effectiveSubscriptionFrequency,
                enrolledVehicleIndexes: enrolledMaintenanceVehicles.map(
                  (candidate) => candidate.index,
                ),
              }
            : undefined,
      });

      // Use the app's configured Expo scheme so Stripe can return to the
      // authenticated native session instead of leaving the customer in Safari.
      const checkoutOrigin = Linking.createURL("");
      const checkoutRedirectUrl = Linking.createURL("booking/success");
      const checkoutResult = await createBookingCheckout({
        draftId,
        origin: checkoutOrigin,
        couponCode: appliedCoupon?.code ?? "",
        giftCardCode: appliedGiftCard?.code,
        giftCardPin: appliedGiftCard && giftCardPin.trim() ? giftCardPin.trim() : undefined,
      });

      if (checkoutResult.status === "completed" && checkoutResult.appointmentId) {
        setIsLoading(false);
        router.replace(`/appointments/${checkoutResult.appointmentId}`);
        return;
      }

      const { url } = checkoutResult;
      if (!url) {
        throw new Error("Failed to create checkout session");
      }

      setIsLoading(false);
      const browserResult = await openAuthSession(url, checkoutRedirectUrl);

      // The webhook is authoritative, but confirm from the signed-in native
      // client as soon as Checkout returns so the appointment appears without
      // requiring a refresh or a trip through the web claim flow.
      setIsLoading(true);
      try {
        const result = await confirmBookingCheckout({ resumeToken });
        if (result.success && result.appointmentId) {
          router.replace(`/appointments/${result.appointmentId}`);
          return;
        }
      } catch (confirmErr) {
        console.warn("Could not confirm checkout immediately:", confirmErr);
      }

      const returnState = browserResult.type === "success" ? "" : "&checkout=closed";
      router.replace(`/booking/success?token=${encodeURIComponent(resumeToken)}${returnState}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create booking";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Screen scrollRef={scrollRef}>
      {/* Top bar: back, progress, one plain question */}
      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={step > 1 ? "Back" : "Cancel"}
            hitSlop={10}
            onPress={() => (step > 1 ? setStep((prev) => (prev - 1) as any) : router.back())}
            className="h-9 w-9 items-center justify-center rounded-full bg-secondary active:opacity-70"
          >
            {step > 1 ? <ArrowLeft size={18} color={THEME.light.foreground} /> : <XIcon size={18} color={THEME.light.foreground} />}
          </Pressable>
          <Text className="text-[13px] font-medium text-muted-foreground">{step} of 5</Text>
        </View>
        <View className="h-1 overflow-hidden rounded-full bg-secondary">
          <View className="h-1 rounded-full bg-accent" style={{ width: `${step * 20}%` }} />
        </View>
        <Text className="mt-1 text-[30px] font-bold leading-9 tracking-[-0.6px] text-foreground">
          {step === STEP_WHERE
            ? "Where's the car?"
            : step === STEP_CAR
              ? "Which car?"
              : step === STEP_DETAIL
                ? "Pick your detail"
                : step === STEP_WHEN
                  ? "When works for you?"
                  : "Review and book"}
        </Text>
      </View>

      {error ? (
        <View className="rounded-xl border border-destructive/30 bg-destructive/10 p-3">
          <Text className="text-xs font-medium text-destructive">{error}</Text>
        </View>
      ) : null}

      {/* STEP 1: Address & Location */}
      {step === STEP_WHERE ? (
        <View key="step-1" className="gap-4">
          <AddressSearch
            value={address}
            onChange={setAddress}
            onTravelQuoteChange={setTravelQuote}
            label="Driveway or office"
            showNotes={true}
          />

          {(travelQuote as any)?.isOutOfArea ||
          (travelQuote as any)?.status === "out_of_area" ||
          (travelQuote as any)?.outOfArea ? (
            <Card className="border border-amber-500/40 bg-amber-500/10">
              <CardContent className="gap-2.5 p-4">
                <Text className="text-sm font-bold">
                  Outside standard service radius
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Submit a quick request and we will review travel options for your location.
                </Text>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isSubmittingOutOfArea || outOfAreaSubmitted}
                  onPress={handleSubmitOutOfArea}
                >
                  <Text className="text-xs font-semibold">
                    {outOfAreaSubmitted
                      ? "Out-of-Area Request Sent"
                      : isSubmittingOutOfArea
                        ? "Submitting..."
                        : "Request Out-of-Area Review"}
                  </Text>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <Button
            size="lg"
            disabled={!canProceedToNext()}
            onPress={handleNext}
            className="w-full flex-row items-center justify-center gap-2 mt-2"
          >
            <Text className="font-bold text-primary-foreground">Continue</Text>
            <ArrowRight size={18} color={THEME.light.primaryForeground} />
          </Button>
        </View>
      ) : null}

      {/* When: picked last, once the job length is known */}
      {step === STEP_WHEN ? (
        <View key="step-2" className="gap-4">
          <TimeSlotPicker
            selectedDate={scheduledDate}
            onDateChange={setScheduledDate}
            selectedTime={scheduledTime}
            onTimeChange={setScheduledTime}
            durationMinutes={totalDurationMinutes || 120}
          />

          <Button
            size="lg"
            disabled={!canProceedToNext()}
            onPress={handleNext}
            className="w-full flex-row items-center justify-center gap-2 mt-2"
          >
            <Text className="font-bold text-primary-foreground">Continue</Text>
            <ArrowRight size={18} color={THEME.light.primaryForeground} />
          </Button>
        </View>
      ) : null}

      {/* Which car, and its condition */}
      {step === STEP_CAR ? (
        <View key="step-3" className="gap-5 pb-6">
          <View className="gap-3">
            {myVehicles?.length ? (
              <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Your garage
              </Text>
            ) : null}

            {myVehicles?.length ? (
              <View className="gap-3">
                {myVehicles.map((v) => {
                  const key = `existing-${v._id}`;
                  const isSelected = selectedVehicles.some((item) => item.key === key);
                  const selection = selectedVehicles.find((item) => item.key === key);

                  return (
                    <Card
                      key={v._id}
                      className={`border overflow-hidden ${
                        isSelected ? "border-accent bg-accent/5" : "border-border bg-card"
                      }`}
                    >
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => toggleSavedVehicle(v)}
                        className="flex-row items-center justify-between p-4 active:bg-secondary/40"
                      >
                        <View className="flex-row items-center gap-3 flex-1">
                          <View
                            className={`h-9 w-9 items-center justify-center rounded-xl ${
                              isSelected ? "bg-accent" : "bg-secondary"
                            }`}
                          >
                            <CarFront
                              size={18}
                              color={
                                isSelected
                                  ? THEME.light.accentForeground
                                  : THEME.light.foreground
                              }
                            />
                          </View>
                          <View className="flex-1">
                            <Text className="font-bold text-sm">
                              {v.year} {v.make} {v.model}
                            </Text>
                            <Text className="text-xs text-muted-foreground">
                              {v.vehicleType?.name || v.size || "Standard"}
                              {v.color ? ` · ${v.color}` : ""}
                            </Text>
                          </View>
                        </View>

                        <View
                          className={`h-6 w-6 items-center justify-center rounded-full border ${
                            isSelected ? "border-accent bg-accent" : "border-border"
                          }`}
                        >
                          {isSelected ? <Check size={14} color="#fff" /> : null}
                        </View>
                      </Pressable>

                      {/* Condition Questions (Pet Hair & Heavy Soil) */}
                      {isSelected ? (
                        <CardContent className="gap-3 p-4 pt-0 border-t border-border/40">
                          {!selection?.vehicleTypeId && (
                            <VehicleCategoryPicker
                              value={selection?.vehicleTypeId}
                              onSelect={(type) =>
                                void assignSavedVehicleCategory(v._id, type)
                              }
                              disabled={savingCategoryId === v._id}
                            />
                          )}
                          <Text className="text-xs font-bold text-muted-foreground uppercase tracking-wider mt-2">
                            Vehicle Condition
                          </Text>

                          {/* Pet Hair Toggle */}
                          <View className="flex-row items-center justify-between rounded-xl bg-secondary/50 px-3 py-2.5">
                            <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                              <Dog size={16} color={THEME.light.accent} />
                              <View className="flex-1">
                                <Text className="text-[15px] font-medium">Pet hair</Text>
                                <Text className="text-[11px] text-muted-foreground">
                                  Deep pet hair extraction (+ ${getPetFeeForVehicle(selection?.size || v.size || "medium").toFixed(2)})
                                </Text>
                              </View>
                            </View>
                            <NativeSwitch
                              value={Boolean(selection?.hasPet)}
                              onValueChange={(val) => updateVehicleCondition(key, { hasPet: val })}
                              trackColor={{ true: THEME.light.accent }}
                            />
                          </View>

                          {/* Heavy Soil / Bio Toggle */}
                          <View className="flex-row items-center justify-between rounded-xl bg-secondary/50 px-3 py-2.5">
                            <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                              <Sparkles size={16} color={THEME.light.accent} />
                              <View className="flex-1">
                                <Text className="text-[15px] font-medium">Heavy mud or soil</Text>
                                <Text className="text-[11px] text-muted-foreground">
                                  Excessive mud, bio, or heavy staining
                                </Text>
                              </View>
                            </View>
                            <NativeSwitch
                              value={Boolean(selection?.hasHeavySoil)}
                              onValueChange={(val) =>
                                updateVehicleCondition(key, { hasHeavySoil: val })
                              }
                              trackColor={{ true: THEME.light.accent }}
                            />
                          </View>
                        </CardContent>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Ad-hoc Vehicle Additions */}
          {adHocVehicles.map((adhoc, idx) => (
            <Card key={idx} className="border border-border p-4 gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="font-bold text-sm">
                  Vehicle {selectedVehicles.length + idx + 1}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAdHocVehicles(adHocVehicles.filter((_, i) => i !== idx))}
                  className="p-1 rounded-full active:bg-secondary"
                >
                  <Trash2 size={16} color={THEME.light.destructive} />
                </Pressable>
              </View>

              <VehicleLookup
                title=""
                value={adhoc}
                onChange={(updated) => {
                  const next = [...adHocVehicles];
                  next[idx] = { ...next[idx], ...updated };
                  setAdHocVehicles(next);
                }}
              />

              {/* Condition Questions for Ad-hoc Vehicle */}
              <View className="gap-2.5 pt-2 border-t border-border/40">
                <Text className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Vehicle Condition
                </Text>

                <View className="flex-row items-center justify-between rounded-xl bg-secondary/50 px-3 py-2.5">
                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                    <Dog size={16} color={THEME.light.accent} />
                    <View className="flex-1">
                      <Text className="text-[15px] font-medium">Pet hair</Text>
                      <Text className="text-[11px] text-muted-foreground">
                        Deep pet hair extraction (+ ${getPetFeeForVehicle(adhoc.size || "medium").toFixed(2)})
                      </Text>
                    </View>
                  </View>
                  <NativeSwitch
                    value={Boolean(adhoc.hasPet)}
                    onValueChange={(val) => {
                      const next = [...adHocVehicles];
                      next[idx] = { ...next[idx], hasPet: val };
                      setAdHocVehicles(next);
                    }}
                    trackColor={{ true: THEME.light.accent }}
                  />
                </View>

                <View className="flex-row items-center justify-between rounded-xl bg-secondary/50 px-3 py-2.5">
                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                    <Sparkles size={16} color={THEME.light.accent} />
                    <View className="flex-1">
                      <Text className="text-[15px] font-medium">Heavy mud or soil</Text>
                      <Text className="text-[11px] text-muted-foreground">
                        Excessive mud, bio, or heavy staining
                      </Text>
                    </View>
                  </View>
                  <NativeSwitch
                    value={Boolean(adhoc.hasHeavySoil)}
                    onValueChange={(val) => {
                      const next = [...adHocVehicles];
                      next[idx] = { ...next[idx], hasHeavySoil: val };
                      setAdHocVehicles(next);
                    }}
                    trackColor={{ true: THEME.light.accent }}
                  />
                </View>
              </View>
            </Card>
          ))}

          {/* Add Another Car Button (Full Height, No Clipping) */}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              setAdHocVehicles([
                ...adHocVehicles,
                { year: "", make: "", model: "", size: "medium", hasPet: false, hasHeavySoil: false },
              ])
            }
            className="h-12 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card active:bg-secondary"
          >
            <Plus size={16} color={THEME.light.foreground} />
            <Text className="font-semibold text-sm text-foreground">
              {targetVehicles.length || adHocVehicles.length ? "Add another car" : "Add a car"}
            </Text>
          </Pressable>

          {/* Proceed Button */}
          <Button
            size="lg"
            disabled={!canProceedToNext()}
            onPress={handleNext}
            className="w-full flex-row items-center justify-center gap-2 mt-3 mb-8"
          >
            <Text className="font-bold text-primary-foreground">Continue</Text>
            <ArrowRight size={18} color={THEME.light.primaryForeground} />
          </Button>
        </View>
      ) : null}

      {/* Packages, upgrades and add-ons per car */}
      {step === STEP_DETAIL ? (
        <View key="step-4" className="gap-5 pb-8">
          <View className="gap-8">
            {targetVehicles.map((v, vIdx) => {
              const pricingCtx = { vehicleSize: v.size, vehicleTypeId: v.vehicleTypeId };
              const currentServices = vehicleServices[v.key] || [];

              // Filter services available for this vehicle AND allowed for current condition
              const vehicleAvailableServices = (allServices || []).filter((s) => {
                if (s.isActive === false) return false;
                if (!isServiceAvailableForVehicle(s, pricingCtx)) return false;
                if (!isServiceAllowedForCondition(s, { hasPet: v.hasPet, hasHeavySoil: v.hasHeavySoil })) {
                  return false; // Strictly omit disallowed services when pet hair or heavy mud is selected
                }
                return true;
              });

              const coreServices = vehicleAvailableServices.filter(
                (s) =>
                  normalizeServiceType(s.serviceType) === "standard" &&
                  getServiceBookingRole(s) === "core",
              );

              const upgradeServices = vehicleAvailableServices.filter(
                (s) =>
                  normalizeServiceType(s.serviceType) === "standard" &&
                  getServiceBookingRole(s) === "upgrade",
              );

              const addonServices = vehicleAvailableServices.filter(
                (s) => getServiceBookingRole(s) === "addon",
              );

              // Sort lists by lowest to highest price
              const standardGroups = PACKAGE_CATEGORY_ORDER.map((slug) => ({
                slug,
                name: PACKAGE_CATEGORY_LABELS[slug],
                services: coreServices
                  .filter((s) => getPackageCategorySlug(s) === slug)
                  .sort(
                    (a, b) =>
                      getEffectiveServicePricingForVehicle(a, pricingCtx).price -
                      getEffectiveServicePricingForVehicle(b, pricingCtx).price,
                  ),
              })).filter((group) => group.services.length > 0);

              const sortedUpgradeServices = [...upgradeServices].sort(
                (a, b) =>
                  getEffectiveServicePricingForVehicle(a, pricingCtx).price -
                  getEffectiveServicePricingForVehicle(b, pricingCtx).price,
              );

              const addonGroups = ADDON_CATEGORY_ORDER.map((slug) => ({
                slug,
                name: ADDON_CATEGORY_LABELS[slug],
                services: addonServices
                  .filter((s) => getAddonCategorySlug(s) === slug)
                  .sort(
                    (a, b) =>
                      getEffectiveServicePricingForVehicle(a, pricingCtx).price -
                      getEffectiveServicePricingForVehicle(b, pricingCtx).price,
                  ),
              })).filter((group) => group.services.length > 0);

              const coreIds = new Set(coreServices.map((s) => String(s._id)));
              const selectedPackage = coreServices.find((s) => currentServices.includes(s._id));
              const selectedUpgrades = upgradeServices.filter((s) => currentServices.includes(s._id));
              const selectedAddons = addonServices.filter((s) => currentServices.includes(s._id));

              const priceOf = (svc: (typeof coreServices)[number]) =>
                getEffectiveServicePricingForVehicle(svc, pricingCtx);

              return (
                <View key={v.key} className="gap-5">
                  <Text className="-mb-1 text-[15px] text-muted-foreground">
                    {targetVehicles.length > 1 ? `Car ${vIdx + 1} · ` : "For your "}
                    <Text className="text-[15px] font-semibold text-foreground">{v.label}</Text>
                  </Text>

                  {selectedPackage && !choosingPackage[v.key] ? (
                    <Section title="Your package">
                      <OptionRow
                        first
                        kind="radio"
                        selected
                        title={selectedPackage.name}
                        description={selectedPackage.description}
                        minutes={priceOf(selectedPackage).duration}
                        price={`${money(priceOf(selectedPackage).price)}`}
                        onPress={() => setChoosingPackage((prev) => ({ ...prev, [v.key]: true }))}
                      />
                      <Row
                        title="Change package"
                        action="Change"
                        onPress={() => setChoosingPackage((prev) => ({ ...prev, [v.key]: true }))}
                      />
                    </Section>
                  ) : (
                    standardGroups.map((group, gi) => (
                      <Section
                        key={group.slug}
                        title={group.name}
                        footer={gi === 0 && !selectedPackage ? "Pick one to start. Extras come next." : undefined}
                      >
                        {group.services.map((pkg, i) => (
                          <OptionRow
                            key={pkg._id}
                            first={i === 0}
                            kind="radio"
                            selected={selectedPackage?._id === pkg._id}
                            title={pkg.name}
                            description={pkg.description}
                            minutes={priceOf(pkg).duration}
                            price={`${money(priceOf(pkg).price)}`}
                            onPress={() => {
                              handleSelectPackage(v.key, pkg._id, coreIds);
                              setChoosingPackage((prev) => ({ ...prev, [v.key]: false }));
                              scrollRef.current?.scrollTo({ y: 0, animated: true });
                            }}
                          />
                        ))}
                      </Section>
                    ))
                  )}

                  {selectedPackage && !choosingPackage[v.key] && sortedUpgradeServices.length > 0 ? (
                    <CollapsibleSection
                      title="Upgrades"
                      summary={selectedUpgrades.length ? `${selectedUpgrades.length} added` : "Optional"}
                      defaultOpen={selectedUpgrades.length > 0}
                    >
                      {sortedUpgradeServices.map((upg, i) => (
                        <OptionRow
                          key={upg._id}
                          first={i === 0}
                          kind="check"
                          selected={selectedUpgrades.some((x) => x._id === upg._id)}
                          title={upg.name}
                          description={upg.description}
                          minutes={priceOf(upg).duration}
                          price={`+${money(priceOf(upg).price)}`}
                          onPress={() => handleToggleAddon(v.key, upg._id)}
                        />
                      ))}
                    </CollapsibleSection>
                  ) : null}

                  {selectedPackage && !choosingPackage[v.key] && addonGroups.length > 0 ? (
                    <CollapsibleSection
                      title="Add-ons"
                      summary={selectedAddons.length ? `${selectedAddons.length} added` : "Optional"}
                      defaultOpen={selectedAddons.length > 0}
                    >
                      {addonGroups.map((group, gi) => (
                        <View key={group.slug}>
                          <Text className={`px-4 pb-1 text-[12px] font-semibold uppercase tracking-[0.6px] text-muted-foreground ${gi === 0 ? "pt-1" : "pt-4"}`}>
                            {group.name}
                          </Text>
                          {group.services.map((addon, i) => (
                            <OptionRow
                              key={addon._id}
                              first={i === 0}
                              kind="check"
                              selected={selectedAddons.some((x) => x._id === addon._id)}
                              title={addon.name}
                              description={addon.description}
                              minutes={priceOf(addon).duration}
                              price={`+${money(priceOf(addon).price)}`}
                              onPress={() => handleToggleAddon(v.key, addon._id)}
                            />
                          ))}
                        </View>
                      ))}
                    </CollapsibleSection>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* Bottom Navigation to Step 5 (Review & Checkout) */}
          <Button
            size="lg"
            disabled={!canProceedToNext()}
            onPress={handleNext}
            className="w-full flex-row items-center justify-center gap-2 mt-2 mb-8"
          >
            <Text className="font-bold text-primary-foreground">Continue</Text>
            <ArrowRight size={18} color={THEME.light.primaryForeground} />
          </Button>
        </View>
      ) : null}

      {/* STEP 5: Dedicated Review & Stripe Checkout Screen (Single Screen View) */}
      {step === STEP_REVIEW ? (
        <View key="step-5" className="gap-5 pb-8">
          {/* What, when, where — each line jumps back to its step */}
          <Section>
            <Row
              first
              title={
                scheduledDate
                  ? `${new Date(`${scheduledDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${formatTime12h(scheduledTime)}`
                  : "Pick a time"
              }
              subtitle={`About ${formatDuration(totalDurationMinutes)}`}
              leading={<IconTile sf="calendar" tint="#e8710a" />}
              action="Change"
              onPress={() => setStep(STEP_WHEN)}
            />
            <Row
              title={address.street || "Your address"}
              subtitle={[address.city, address.state].filter(Boolean).join(", ")}
              leading={<IconTile sf="mappin.and.ellipse" tint="#d14a4a" />}
              action="Change"
              onPress={() => setStep(STEP_WHERE)}
            />
            {targetVehicles.map((v) => {
              const pricingCtx = { vehicleSize: v.size, vehicleTypeId: v.vehicleTypeId };
              const chosen = (allServices || []).filter((sv) => (vehicleServices[v.key] || []).includes(sv._id));
              const subtotal = chosen.reduce((sum, sv) => sum + getEffectiveServicePricingForVehicle(sv, pricingCtx).price, 0);
              return (
                <Row
                  key={v.key}
                  title={v.label}
                  subtitle={[...chosen.map((sv) => sv.name), v.hasPet ? "Pet hair" : null].filter(Boolean).join(" · ")}
                  value={money(subtotal)}
                  leading={<IconTile sf="car.fill" tint="#4a5568" />}
                  onPress={() => setStep(STEP_DETAIL)}
                />
              );
            })}
          </Section>

          {maintenanceEligibleVehicles.length > 0 ? (
            <Section
              title={maintenancePlan?.name ?? "Maintenance Club"}
              footer={`Swap the one-time ${maintenanceIncludedServiceNames} for member pricing. Cancel anytime.`}
            >
              {maintenanceEligibleVehicles.map((candidate, i) => (
                <ToggleRow
                  key={candidate.vehicle.key}
                  first={i === 0}
                  label={candidate.vehicle.label}
                  detail={`$${candidate.planPrice.toFixed(2)}/${effectiveSubscriptionFrequency === "monthly" ? "mo" : "2 wks"} · save $${candidate.savings.toFixed(2)}`}
                  value={Boolean(subscriptionSelections[candidate.vehicle.key])}
                  onValueChange={(checked) =>
                    setSubscriptionSelections((prev) => ({ ...prev, [candidate.vehicle.key]: checked }))
                  }
                />
              ))}
              {availableFrequencies.length > 1 && maintenanceSelected ? (
                <View className="border-t border-border/70 p-3">
                  <Segmented
                    options={availableFrequencies.map((f) => ({ key: f, label: f === "monthly" ? "Monthly" : "Every 2 weeks" }))}
                    value={effectiveSubscriptionFrequency}
                    onChange={setSubscriptionFrequency}
                  />
                </View>
              ) : null}
            </Section>
          ) : null}

          {/* The receipt */}
          <Section title="Price">
            <ReceiptLine first label="Detailing" value={`$${totalServicePrice.toFixed(2)}`} />
            {petFeeTotal > 0 ? <ReceiptLine label="Pet hair" value={`$${petFeeTotal.toFixed(2)}`} /> : null}
            {travelQuote && travelQuote.fee > 0 ? (
              <ReceiptLine label={`Travel · ${travelQuote.distanceMiles.toFixed(1)} mi`} value={`$${travelQuote.fee.toFixed(2)}`} />
            ) : null}
            {appliedCoupon && discountAmount > 0 ? (
              <ReceiptLine label={`Promo ${appliedCoupon.code}`} value={`−$${discountAmount.toFixed(2)}`} positive />
            ) : null}
            {SALES_TAX_ENABLED ? <ReceiptLine label="Sales tax" value="Added at checkout" muted /> : null}
            <ReceiptLine label="Total" value={`$${finalTotal.toFixed(2)}`} strong />
            {appliedGiftCard && giftCardToday > 0 ? (
              <>
                <ReceiptLine label={`Gift card •••• ${appliedGiftCard.codeLast4}`} value={`−$${giftCardToday.toFixed(2)}`} positive />
                <ReceiptLine label="Due today" value={`$${chargeToday.toFixed(2)}`} />
              </>
            ) : null}
          </Section>

          {!maintenanceSelected ? (
            <Section
              title="How you'd like to pay"
              footer={
                paymentOption === "deposit"
                  ? `$${chargeToday.toFixed(2)} today to hold your spot. The rest is invoiced after the detail.`
                  : paymentOption === "full"
                    ? `Pay $${chargeToday.toFixed(2)} now and you're all set.`
                    : `$${chargeToday.toFixed(2)} today to hold your spot. Pay the rest in person with cash or card.`
              }
            >
              <View className="p-3">
                <Segmented
                  options={[
                    { key: "deposit", label: "Deposit" },
                    { key: "full", label: "Pay in full" },
                    { key: "in_person", label: "At the detail" },
                  ]}
                  value={paymentOption}
                  onChange={setPaymentOption}
                />
              </View>
            </Section>
          ) : (
            <Section footer={`Then $${maintenanceTotalPerCycle.toFixed(2)} each ${effectiveSubscriptionFrequency === "monthly" ? "month" : "two weeks"}. Includes pet and travel fees.`}>
              <ReceiptLine first label="Membership due today" value={`$${maintenanceTotalPerCycle.toFixed(2)}`} strong />
            </Section>
          )}

          <CollapsibleSection
            title="Promo or gift card"
            summary={appliedCoupon || appliedGiftCard ? "Applied" : "Add"}
            defaultOpen={Boolean(appliedCoupon || appliedGiftCard)}
          >
            <CodeField
              first
              placeholder="Promo code"
              value={promoCodeInput}
              onChangeText={(value) => {
                setPromoCodeInput(value);
                setPromoStatus("idle");
                setPromoError(null);
              }}
              onApply={handleApplyPromoCode}
              checking={promoStatus === "checking"}
              note={
                appliedCoupon
                  ? { ok: true, text: `${appliedCoupon.code} saves $${discountAmount.toFixed(2)}` }
                  : promoStatus === "invalid"
                    ? { ok: false, text: promoError ?? "That code isn't valid." }
                    : undefined
              }
            />
            <CodeField
              placeholder="Gift card code"
              value={giftCardCodeInput}
              onChangeText={(value) => {
                setGiftCardCodeInput(value.toUpperCase());
                setGiftCardStatus("idle");
                setGiftCardError(null);
                if (!value.trim()) {
                  setAppliedGiftCard(null);
                  setGiftCardNeedsPin(false);
                }
              }}
              onApply={handleApplyGiftCard}
              checking={giftCardStatus === "checking"}
              note={
                appliedGiftCard
                  ? { ok: true, text: `•••• ${appliedGiftCard.codeLast4} covers $${giftCardToday.toFixed(2)} of today's payment` }
                  : giftCardError
                    ? { ok: false, text: giftCardError }
                    : undefined
              }
            />
            {giftCardNeedsPin ? (
              <CodeField
                placeholder="4-digit PIN"
                value={giftCardPin}
                onChangeText={(value) => setGiftCardPin(value.replace(/\D/g, "").slice(0, 4))}
                keyboardType="number-pad"
              />
            ) : null}
          </CollapsibleSection>

          <CollapsibleSection title="Photos for your detailer" summary={beforePhotos.length ? `${beforePhotos.length} added` : "Optional"}>
            <Row
              first
              title={isUploadingBeforePhoto ? "Uploading…" : "Add a photo"}
              subtitle="Stains, pet hair or problem spots help us plan."
              leading={<IconTile sf="camera.fill" tint="#5b6ee1" />}
              onPress={isUploadingBeforePhoto ? undefined : handleUploadBeforePhoto}
            />
          </CollapsibleSection>

          <Section>
            <ToggleRow first label="Text me when we're on the way" value={smsOptIn} onValueChange={setSmsOptIn} />
            <ToggleRow label="Email me offers now and then" value={marketingEmails} onValueChange={setMarketingEmails} />
          </Section>

          {!isOnline ? (
            <Text className="text-center text-xs font-semibold text-amber-600">You&apos;re offline. Reconnect to finish booking.</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={isLoading || !isOnline}
            onPress={handleSubmitBooking}
            className="h-14 flex-row items-center justify-between rounded-2xl bg-primary px-5 active:opacity-85"
            style={{ opacity: isLoading || !isOnline ? 0.6 : 1 }}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={THEME.light.primaryForeground} style={{ flex: 1 }} />
            ) : (
              <>
                <Text className="text-[17px] font-semibold text-primary-foreground">
                  {maintenanceSelected ? "Start membership" : "Book it"}
                </Text>
                <Text className="text-[17px] font-semibold text-primary-foreground">
                  {`$${chargeToday.toFixed(2)} today`}
                </Text>
              </>
            )}
          </Pressable>
          <Text className="-mt-2 text-center text-[12px] text-muted-foreground">You'll confirm payment securely with Stripe.</Text>
        </View>
      ) : null}
    </Screen>
  );
}
