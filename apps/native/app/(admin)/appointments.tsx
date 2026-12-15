import * as React from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useMutation, useQuery } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Doc, Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import {
  Calendar,
  CalendarDays,
  CarFront,
  CheckCircle2,
  Clock,
  DollarSign,
  Filter,
  MapPin,
  MessageSquare,
  Phone,
  Play,
  Search,
  X,
} from "lucide-react-native";

import { EmptyState } from "@/components/empty-state";
import { Screen, ScreenHeader } from "@/components/screen";
import { StatusPill } from "@/components/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

const STATUS_FILTERS = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Confirmed", value: "confirmed" },
  { label: "In Progress", value: "in_progress" },
  { label: "Completed", value: "completed" },
  { label: "Cancelled", value: "cancelled" },
] as const;

export default function AdminAppointmentsScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const appointments = useQuery(api.appointments.listWithDetails, isAdmin ? {} : "skip");
  const updateStatusMutation = useMutation(api.appointments.updateStatus);
  const rescheduleMutation = useMutation(api.appointments.reschedule);
  const updateAppointmentMutation = useMutation(api.appointments.update);
  const updateTravelFeeMutation = useMutation(api.appointments.updateTravelFee);
  const applyWorkAdjustmentMutation = useMutation(
    api.appointments.applyWorkAdjustment,
  );
  const deleteAppointmentMutation = useMutation(
    api.appointments.deleteAppointment,
  );
  const retryInvoiceMutation = useMutation(
    api.appointments.retryInvoiceGeneration,
  );
  const allServices = useQuery(api.services.list, isAdmin ? {} : "skip");
  const generatePhotoUploadUrl = useMutation(
    api.appointments.generateAppointmentPhotoUploadUrl,
  );
  const addAppointmentPhotos = useMutation(api.appointments.addAppointmentPhotos);

  const [filterStatus, setFilterStatus] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [selectedAppointment, setSelectedAppointment] = React.useState<any | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [rescheduleTime, setRescheduleTime] = React.useState("");
  const [appointmentNotes, setAppointmentNotes] = React.useState("");
  const [locationNotes, setLocationNotes] = React.useState("");
  const [travelFeeInput, setTravelFeeInput] = React.useState("");
  const [adjServiceIds, setAdjServiceIds] = React.useState<Id<"services">[]>([]);
  const [adjReason, setAdjReason] = React.useState("");
  const [isApplyingAdj, setIsApplyingAdj] = React.useState(false);
  const [isSavingTravel, setIsSavingTravel] = React.useState(false);
  const [isSavingAppointment, setIsSavingAppointment] = React.useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = React.useState(false);
  const appointmentDetails = useQuery(
    api.appointments.getByIdWithDetails,
    selectedAppointment ? { appointmentId: selectedAppointment._id } : "skip",
  );
  const adjustments = useQuery(
    api.appointments.listAdjustments,
    isAdmin && selectedAppointment
      ? { appointmentId: selectedAppointment._id }
      : "skip",
  );
  const adjPreview = useQuery(
    api.appointments.previewWorkAdjustment,
    isAdmin &&
      selectedAppointment &&
      adjServiceIds.length > 0 &&
      (selectedAppointment.vehicleIds?.length ?? 0) > 0
      ? {
          appointmentId: selectedAppointment._id,
          vehicleIds: selectedAppointment.vehicleIds,
          serviceIds: adjServiceIds,
          reason: adjReason.trim() || "Preview",
        }
      : "skip",
  );

  React.useEffect(() => {
    if (!selectedAppointment) return;
    setRescheduleDate(selectedAppointment.scheduledDate ?? "");
    setRescheduleTime(selectedAppointment.scheduledTime ?? "");
    setAppointmentNotes(selectedAppointment.notes ?? "");
    setLocationNotes(selectedAppointment.location?.notes ?? "");
    setTravelFeeInput(String(selectedAppointment.travelFee ?? 0));
    setAdjServiceIds(selectedAppointment.serviceIds ?? []);
    setAdjReason("");
  }, [selectedAppointment]);

  const handleSaveTravelFee = async () => {
    if (!selectedAppointment) return;
    const fee = Number(travelFeeInput);
    if (!Number.isFinite(fee) || fee < 0) {
      Alert.alert("Invalid fee", "Enter a valid non-negative travel fee.");
      return;
    }
    setIsSavingTravel(true);
    try {
      await updateTravelFeeMutation({
        appointmentId: selectedAppointment._id,
        travelFee: fee,
      });
      Alert.alert("Travel fee updated", `Travel fee set to $${fee.toFixed(2)}.`);
    } catch (err) {
      Alert.alert(
        "Could not update travel fee",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsSavingTravel(false);
    }
  };

  const handleApplyAdjustment = async () => {
    if (!selectedAppointment || adjServiceIds.length === 0) return;
    if (!adjReason.trim()) {
      Alert.alert("Reason required", "Enter a short reason for the work adjustment.");
      return;
    }
    setIsApplyingAdj(true);
    try {
      const res = await applyWorkAdjustmentMutation({
        appointmentId: selectedAppointment._id,
        vehicleIds: selectedAppointment.vehicleIds ?? [],
        serviceIds: adjServiceIds,
        reason: adjReason.trim(),
      });
      setAdjReason("");
      Alert.alert(
        "Adjustment applied",
        `Invoice action: ${res.invoiceAction.replace(/_/g, " ")}.`,
      );
    } catch (err) {
      Alert.alert(
        "Could not apply adjustment",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsApplyingAdj(false);
    }
  };

  const handleDeleteAppointment = () => {
    if (!selectedAppointment) return;
    Alert.alert(
      "Delete appointment?",
      "This removes the appointment permanently if it has no paid invoices.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsUpdatingStatus(true);
            try {
              await deleteAppointmentMutation({
                appointmentId: selectedAppointment._id,
              });
              setSelectedAppointment(null);
              Alert.alert("Deleted", "Appointment removed.");
            } catch (err) {
              Alert.alert(
                "Could not delete",
                err instanceof Error ? err.message : "Try again.",
              );
            } finally {
              setIsUpdatingStatus(false);
            }
          },
        },
      ],
    );
  };

  const filteredAppointments = (appointments || []).filter((apt: any) => {
    if (filterStatus !== "all" && apt.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const nameMatch = apt.user?.name?.toLowerCase().includes(q);
      const emailMatch = apt.user?.email?.toLowerCase().includes(q);
      const dateMatch = apt.scheduledDate?.includes(q);
      return nameMatch || emailMatch || dateMatch;
    }
    return true;
  });

  const handleStatusChange = async (appointmentId: Id<"appointments">, newStatus: string) => {
    setIsUpdatingStatus(true);
    try {
      await updateStatusMutation({
        appointmentId,
        status: newStatus as any,
      });
      setSelectedAppointment(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update appointment status";
      Alert.alert("Error", msg);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReschedule = async () => {
    if (!selectedAppointment) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate)) {
      Alert.alert("Invalid date", "Use YYYY-MM-DD.");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(rescheduleTime)) {
      Alert.alert("Invalid time", "Use 24-hour HH:MM.");
      return;
    }
    setIsSavingAppointment(true);
    try {
      await rescheduleMutation({
        appointmentId: selectedAppointment._id,
        newDate: rescheduleDate,
        newTime: rescheduleTime,
      });
      setSelectedAppointment(null);
      Alert.alert("Appointment rescheduled");
    } catch (error) {
      Alert.alert(
        "Could not reschedule",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setIsSavingAppointment(false);
    }
  };

  const handleSaveAppointment = async () => {
    if (!selectedAppointment) return;
    setIsSavingAppointment(true);
    try {
      await updateAppointmentMutation({
        appointmentId: selectedAppointment._id,
        userId: selectedAppointment.userId,
        vehicleIds: selectedAppointment.vehicleIds,
        serviceIds: selectedAppointment.serviceIds,
        scheduledDate: rescheduleDate,
        scheduledTime: rescheduleTime,
        street: selectedAppointment.location.street,
        city: selectedAppointment.location.city,
        state: selectedAppointment.location.state,
        zip: selectedAppointment.location.zip,
        locationNotes: locationNotes.trim() || undefined,
        notes: appointmentNotes.trim() || undefined,
        petFeeVehicleIds: selectedAppointment.petFeeVehicleIds,
        vehicleServices: selectedAppointment.vehicleServices,
      });
      setSelectedAppointment(null);
      Alert.alert("Appointment updated");
    } catch (error) {
      Alert.alert(
        "Could not update appointment",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setIsSavingAppointment(false);
    }
  };

  const handleAddPhoto = async (stage: "before" | "after") => {
    if (!selectedAppointment) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Photo access needed",
        "Allow photo access to attach service photos.",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setIsUploadingPhoto(true);
    try {
      const contentType = asset.mimeType ?? "image/jpeg";
      const fileName = asset.fileName ?? `photo-${Date.now()}.jpg`;
      const upload = await generatePhotoUploadUrl({ fileName, contentType });
      const uploadResult = await FileSystem.uploadAsync(upload.url, asset.uri, {
        httpMethod: "PUT",
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { "Content-Type": contentType },
      });
      if (uploadResult.status < 200 || uploadResult.status >= 300) {
        throw new Error(`Upload failed (${uploadResult.status})`);
      }

      const vehicle = selectedAppointment.vehicles?.[0];
      await addAppointmentPhotos({
        appointmentId: selectedAppointment._id,
        stage,
        photos: [
          {
            key: upload.key,
            fileName,
            contentType,
            sizeBytes: asset.fileSize ?? 0,
            uploadedAt: Date.now(),
            vehicleId: vehicle?._id,
            vehicleLabel: vehicle
              ? `${vehicle.year} ${vehicle.make} ${vehicle.model}`
              : undefined,
          },
        ],
      });
      Alert.alert(
        "Photo added",
        `${stage === "before" ? "Before" : "After"} photo attached.`,
      );
    } catch (error) {
      Alert.alert(
        "Could not add photo",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader
        eyebrow="Operations"
        title="Appointments"
        description="Filter, inspect, and update live mobile detailing appointments."
      />

      {/* Search Input */}
      <Input
        placeholder="Search by customer name, email, or date (YYYY-MM-DD)"
        value={searchQuery}
        onChangeText={setSearchQuery}
        leftIcon={<Search size={18} color={THEME.light.mutedForeground} />}
      />

      {/* Horizontal Status Filter Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-1"
        contentContainerStyle={{ paddingHorizontal: 4, gap: 6 }}
      >
        {STATUS_FILTERS.map((tab) => {
          const isSelected = filterStatus === tab.value;
          return (
            <Pressable
              key={tab.value}
              accessibilityRole="button"
              onPress={() => setFilterStatus(tab.value)}
              className={`rounded-full px-4 py-2 border ${
                isSelected
                  ? "border-accent bg-accent"
                  : "border-border bg-card active:bg-secondary"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  isSelected ? "text-accent-foreground" : "text-foreground"
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Appointments List */}
      {filteredAppointments.length ? (
        <View className="gap-3">
          {filteredAppointments.map((apt: any) => (
            <Card key={apt._id} className="border border-border">
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedAppointment(apt)}
                className="p-4 gap-3 active:bg-secondary/30"
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 gap-1">
                    <Text className="font-bold text-base">
                      {apt.user?.name || "Customer"}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Calendar size={13} color={THEME.light.mutedForeground} />
                      <Text className="text-xs text-muted-foreground">
                        {apt.scheduledDate} · {apt.scheduledTime} ({apt.duration}m)
                      </Text>
                    </View>
                  </View>
                  <StatusPill status={apt.status} />
                </View>

                {/* Vehicles & Services */}
                <View className="gap-1.5 border-t border-border pt-2.5">
                  <View className="flex-row items-center gap-2">
                    <CarFront size={14} color={THEME.light.mutedForeground} />
                    <Text className="text-xs text-muted-foreground flex-1" numberOfLines={1}>
                      {apt.vehicles?.map((v: any) => `${v.year} ${v.make} ${v.model}`).join(", ") || "Vehicle on file"}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-2">
                    <MapPin size={14} color={THEME.light.mutedForeground} />
                    <Text className="text-xs text-muted-foreground flex-1" numberOfLines={1}>
                      {apt.location?.street}, {apt.location?.city}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between border-t border-border pt-2 mt-1">
                  <Text className="text-xs text-muted-foreground">
                    {apt.services?.length || 0} service(s)
                  </Text>
                  <Text className="font-extrabold text-base text-accent">
                    ${apt.totalPrice?.toFixed(2) || "0.00"}
                  </Text>
                </View>
              </Pressable>
            </Card>
          ))}
        </View>
      ) : (
        <EmptyState
          title="No appointments match"
          description="Try selecting a different status filter or clear your search."
        />
      )}

      {/* Appointment Detail & Status Update Modal */}
      <Modal
        visible={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        title="Appointment Operations"
        description={selectedAppointment?.user?.name || "Customer Detail"}
      >
        {selectedAppointment ? (
          <ScrollView className="gap-4 max-h-[500px]">
            {/* Customer Contact Card */}
            <View className="rounded-2xl border border-border bg-secondary/50 p-4 gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="font-bold text-sm">Customer Info</Text>
                <StatusPill status={selectedAppointment.status} />
              </View>

              {selectedAppointment.user?.phone ? (
                <View className="flex-row gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => Linking.openURL(`tel:${selectedAppointment.user.phone}`)}
                    className="flex-1 flex-row items-center justify-center gap-1.5"
                  >
                    <Phone size={14} color={THEME.light.foreground} />
                    <Text className="text-xs font-semibold">Call</Text>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => Linking.openURL(`sms:${selectedAppointment.user.phone}`)}
                    className="flex-1 flex-row items-center justify-center gap-1.5"
                  >
                    <MessageSquare size={14} color={THEME.light.foreground} />
                    <Text className="text-xs font-semibold">SMS</Text>
                  </Button>
                </View>
              ) : null}

              <Text className="text-xs text-muted-foreground">
                Email: {selectedAppointment.user?.email || "N/A"}
              </Text>
            </View>

            {/* Location & Navigation */}
            <View className="rounded-2xl border border-border bg-secondary/50 p-4 gap-2">
              <Text className="font-bold text-sm">Service Location</Text>
              <Text className="text-xs text-muted-foreground">
                {selectedAppointment.location?.street}, {selectedAppointment.location?.city}, {selectedAppointment.location?.state} {selectedAppointment.location?.zip}
              </Text>
              {selectedAppointment.location?.notes ? (
                <Text className="text-xs italic text-muted-foreground mt-1">
                  Notes: {selectedAppointment.location.notes}
                </Text>
              ) : null}
            </View>

            {/* Edit & Reschedule */}
            <View className="gap-3 rounded-2xl border border-border bg-secondary/50 p-4">
              <Text className="font-bold text-sm">Edit appointment</Text>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Input
                    label="Date"
                    value={rescheduleDate}
                    onChangeText={setRescheduleDate}
                    placeholder="YYYY-MM-DD"
                  />
                </View>
                <View className="flex-1">
                  <Input
                    label="Time"
                    value={rescheduleTime}
                    onChangeText={setRescheduleTime}
                    placeholder="HH:MM"
                  />
                </View>
              </View>
              <Input
                label="Appointment notes"
                value={appointmentNotes}
                onChangeText={setAppointmentNotes}
                placeholder="Internal appointment notes"
              />
              <Input
                label="Location notes"
                value={locationNotes}
                onChangeText={setLocationNotes}
                placeholder="Gate code, parking, or driveway notes"
              />
              <View className="flex-row gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onPress={handleReschedule}
                  disabled={isSavingAppointment}
                >
                  <Text className="text-xs font-semibold">Reschedule</Text>
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onPress={handleSaveAppointment}
                  disabled={isSavingAppointment}
                >
                  <Text className="text-xs font-bold text-primary-foreground">
                    Save edits
                  </Text>
                </Button>
              </View>
            </View>

            <View className="gap-3 rounded-2xl border border-border bg-secondary/50 p-4">
              <Text className="font-bold text-sm">Service Photos</Text>
              <Text className="text-xs text-muted-foreground">
                Before {appointmentDetails?.beforePhotos?.length ?? 0} · After{" "}
                {appointmentDetails?.afterPhotos?.length ?? 0}
              </Text>
              <View className="flex-row gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onPress={() => handleAddPhoto("before")}
                  disabled={isUploadingPhoto}
                >
                  <Text className="text-xs font-semibold">Add Before</Text>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onPress={() => handleAddPhoto("after")}
                  disabled={isUploadingPhoto}
                >
                  <Text className="text-xs font-semibold">Add After</Text>
                </Button>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {[
                  ...(appointmentDetails?.beforePhotos ?? []),
                  ...(appointmentDetails?.afterPhotos ?? []),
                ]
                  .filter((photo: any) => photo.signedUrl)
                  .map((photo: any) => (
                    <Image
                      key={photo.key}
                      source={{ uri: photo.signedUrl }}
                      style={{ width: 84, height: 84, borderRadius: 10 }}
                    />
                  ))}
              </ScrollView>
            </View>

            {/* Travel Fee & Work Adjustments */}
            <View className="gap-2 rounded-xl border border-border p-3">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Travel Fee ($)
              </Text>
              <View className="flex-row gap-2">
                <Input
                  value={travelFeeInput}
                  onChangeText={setTravelFeeInput}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  className="flex-1"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onPress={handleSaveTravelFee}
                  disabled={isSavingTravel}
                >
                  <Text className="text-xs font-semibold">
                    {isSavingTravel ? "Saving..." : "Update"}
                  </Text>
                </Button>
              </View>
            </View>

            <View className="gap-2 rounded-xl border border-border p-3">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                On-Site Work Adjustment
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {(allServices ?? []).map((svc: any) => {
                  const active = adjServiceIds.includes(svc._id);
                  return (
                    <Pressable
                      key={svc._id}
                      onPress={() =>
                        setAdjServiceIds((prev) =>
                          active
                            ? prev.filter((id) => id !== svc._id)
                            : [...prev, svc._id],
                        )
                      }
                      className={`rounded-full border px-2.5 py-1 ${
                        active
                          ? "border-accent bg-accent/15"
                          : "border-border bg-card"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? "text-accent" : "text-muted-foreground"
                        }`}
                      >
                        {svc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {adjPreview ? (
                <Text className="text-xs font-semibold text-foreground">
                  New total: ${(adjPreview.newTotalPrice ?? 0).toFixed(2)} (
                  {(adjPreview.priceDelta ?? 0) >= 0 ? "+" : ""}$
                  {(adjPreview.priceDelta ?? 0).toFixed(2)})
                </Text>
              ) : null}
              <Input
                value={adjReason}
                onChangeText={setAdjReason}
                placeholder="Reason (e.g. upgraded to Deep Reset on site)"
              />
              <Button
                size="sm"
                variant="outline"
                onPress={handleApplyAdjustment}
                disabled={isApplyingAdj || adjServiceIds.length === 0}
              >
                <Text className="text-xs font-semibold">
                  {isApplyingAdj ? "Applying..." : "Apply Work Adjustment"}
                </Text>
              </Button>
              {adjustments?.length ? (
                <View className="gap-1 border-t border-border pt-2">
                  {adjustments.slice(0, 3).map((a: any) => (
                    <Text key={a._id} className="text-[11px] text-muted-foreground">
                      • {a.reason} ({a.priceDelta >= 0 ? "+" : ""}$
                      {(a.priceDelta ?? 0).toFixed(2)})
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>

            {appointmentDetails?.invoice &&
            appointmentDetails.invoice.depositPaid &&
            !appointmentDetails.invoice.stripeInvoiceId ? (
              <Button
                size="sm"
                variant="outline"
                onPress={async () => {
                  const inv = appointmentDetails?.invoice;
                  if (!inv) return;
                  try {
                    await retryInvoiceMutation({
                      invoiceId: inv._id,
                    });
                    Alert.alert(
                      "Retry queued",
                      "Stripe invoice generation has been re-scheduled.",
                    );
                  } catch (err) {
                    Alert.alert(
                      "Could not retry",
                      err instanceof Error ? err.message : "Try again.",
                    );
                  }
                }}
              >
                <Text className="text-xs font-semibold">
                  Retry Stripe Invoice Generation
                </Text>
              </Button>
            ) : null}

            {/* Quick Status Transitions */}
            <View className="gap-2 pt-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Update Status
              </Text>

              <View className="flex-row flex-wrap gap-2">
                {selectedAppointment.status !== "confirmed" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => handleStatusChange(selectedAppointment._id, "confirmed")}
                    disabled={isUpdatingStatus}
                    className="flex-1 border-emerald-500/30 bg-emerald-500/10"
                  >
                    <Text className="text-xs font-bold text-emerald-600">Mark Confirmed</Text>
                  </Button>
                ) : null}

                {selectedAppointment.status !== "in_progress" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => handleStatusChange(selectedAppointment._id, "in_progress")}
                    disabled={isUpdatingStatus}
                    className="flex-1 border-blue-500/30 bg-blue-500/10"
                  >
                    <Text className="text-xs font-bold text-blue-600">Start Service</Text>
                  </Button>
                ) : null}

                {selectedAppointment.status !== "completed" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => handleStatusChange(selectedAppointment._id, "completed")}
                    disabled={isUpdatingStatus}
                    className="flex-1 border-purple-500/30 bg-purple-500/10"
                  >
                    <Text className="text-xs font-bold text-purple-600">Mark Completed</Text>
                  </Button>
                ) : null}

                {selectedAppointment.status !== "cancelled" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => handleStatusChange(selectedAppointment._id, "cancelled")}
                    disabled={isUpdatingStatus}
                    className="flex-1"
                  >
                    <Text className="text-xs font-semibold text-destructive">Cancel</Text>
                  </Button>
                ) : null}
              </View>

              <Button
                variant="destructive"
                size="sm"
                onPress={handleDeleteAppointment}
                disabled={isUpdatingStatus}
                className="mt-1"
              >
                <Text className="text-xs font-bold text-white">
                  Delete Appointment
                </Text>
              </Button>
            </View>
          </ScrollView>
        ) : null}
      </Modal>
    </Screen>
  );
}
