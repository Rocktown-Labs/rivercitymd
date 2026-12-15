import * as React from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileText,
  Navigation,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react-native";

import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import { EmptyState } from "@/components/empty-state";
import { Screen, ScreenHeader } from "@/components/screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

const EXPENSE_CATEGORIES = ["Fuel", "Supplies", "Parking", "Tolls", "Other"] as const;

export default function AdminTripLogsScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const tripLogs = useQuery(api.tripLogs.list, isAdmin ? {} : "skip");

  const [selectedId, setSelectedId] = React.useState<Id<"tripLogs"> | null>(null);
  const detail = useQuery(
    api.tripLogs.getById,
    isAdmin && selectedId ? { tripLogId: selectedId } : "skip",
  );

  const updateDraft = useMutation(api.tripLogs.updateDraft);
  const markCompleted = useMutation(api.tripLogs.markCompleted);
  const reopen = useMutation(api.tripLogs.reopen);
  const upsertExpenseLine = useMutation(api.tripLogs.upsertExpenseLine);
  const deleteExpenseLine = useMutation(api.tripLogs.deleteExpenseLine);
  const createReceiptUploadUrl = useMutation(api.tripLogs.createReceiptUploadUrl);
  const attachReceipt = useMutation(api.tripLogs.attachReceipt);
  const removeReceipt = useMutation(api.tripLogs.removeReceipt);
  const createManualDraft = useMutation(api.tripLogs.createManualDraft);
  const calculateRoute = useAction(api.tripLogs.calculateRoute);
  const exportMonthlyCsv = useAction(api.tripLogs.exportMonthlyCsv);
  const backfillDrafts = useAction(
    api.tripLogs.backfillCompletedAppointmentDrafts,
  );

  const [manualOpen, setManualOpen] = React.useState(false);
  const [mDate, setMDate] = React.useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [mPurpose, setMPurpose] = React.useState("");
  const [mStartAddr, setMStartAddr] = React.useState("");
  const [mStopAddr, setMStopAddr] = React.useState("");
  const [mMiles, setMMiles] = React.useState("");
  const [isCreatingManual, setIsCreatingManual] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [isCalculatingRoute, setIsCalculatingRoute] = React.useState(false);

  const handleCreateManualDraft = async () => {
    if (!mPurpose.trim() || !mStartAddr.trim() || !mStopAddr.trim()) {
      Alert.alert("Missing fields", "Enter purpose, start address, and stop address.");
      return;
    }
    setIsCreatingManual(true);
    try {
      const parsed = Number(mMiles);
      await createManualDraft({
        logDate: mDate.trim(),
        businessPurpose: mPurpose.trim(),
        start: { addressLabel: mStartAddr.trim() },
        stops: [{ addressLabel: mStopAddr.trim() }],
        mileage: {
          mileageSource: "manual",
          finalMiles: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
        },
      });
      setManualOpen(false);
      setMPurpose("");
      setMStartAddr("");
      setMStopAddr("");
      setMMiles("");
      Alert.alert("Created", "Manual trip log draft created.");
    } catch (err) {
      Alert.alert(
        "Could not create trip log",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsCreatingManual(false);
    }
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const now = new Date();
      const fromDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      const toDate = now.toISOString().split("T")[0];
      const res = await exportMonthlyCsv({ fromDate, toDate });
      await Linking.openURL(res.url);
    } catch (err) {
      Alert.alert(
        "Export failed",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleCalculateRoute = async () => {
    if (!detail) return;
    setIsCalculatingRoute(true);
    try {
      const res = await calculateRoute({
        tripLogId: detail._id,
        start: detail.start,
        stops: detail.stops,
      });
      setManualMiles(String(res.finalMiles));
      Alert.alert("Route calculated", `Calculated ${res.finalMiles.toFixed(1)} miles.`);
    } catch (err) {
      Alert.alert(
        "Route calculation failed",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsCalculatingRoute(false);
    }
  };

  // Draft edit fields
  const [purpose, setPurpose] = React.useState("");
  const [manualMiles, setManualMiles] = React.useState("");
  const [isSavingDraft, setIsSavingDraft] = React.useState(false);

  // New expense line fields
  const [expCategory, setExpCategory] = React.useState<string>("Fuel");
  const [expAmount, setExpAmount] = React.useState("");
  const [expMerchant, setExpMerchant] = React.useState("");
  const [expNotes, setExpNotes] = React.useState("");
  const [isAddingExpense, setIsAddingExpense] = React.useState(false);
  const [uploadingExpenseId, setUploadingExpenseId] = React.useState<string | null>(
    null,
  );
  const [isTogglingStatus, setIsTogglingStatus] = React.useState(false);

  React.useEffect(() => {
    if (!detail) return;
    setPurpose(detail.businessPurpose ?? "");
    const miles = detail.finalMiles ?? detail.radarMiles ?? "";
    setManualMiles(miles === "" ? "" : String(miles));
  }, [detail?._id, detail?.businessPurpose, detail?.finalMiles, detail?.radarMiles]);

  const isDraft = detail?.status === "draft";

  const handleSaveDraft = async () => {
    if (!detail) return;
    setIsSavingDraft(true);
    try {
      const parsedMiles = Number(manualMiles);
      await updateDraft({
        tripLogId: detail._id,
        businessPurpose: purpose.trim() || undefined,
        mileage:
          Number.isFinite(parsedMiles) && parsedMiles >= 0
            ? {
                mileageSource: "manual",
                finalMiles: parsedMiles,
              }
            : undefined,
      });
      Alert.alert("Saved", "Trip log draft updated.");
    } catch (err) {
      Alert.alert(
        "Could not save draft",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleAddExpense = async () => {
    if (!detail) return;
    const dollars = Number(expAmount);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      Alert.alert("Invalid amount", "Enter a positive dollar amount.");
      return;
    }
    setIsAddingExpense(true);
    try {
      await upsertExpenseLine({
        tripLogId: detail._id,
        incurredDate: detail.logDate,
        category: expCategory,
        amountCents: Math.round(dollars * 100),
        merchant: expMerchant.trim() || undefined,
        notes: expNotes.trim() || undefined,
      });
      setExpAmount("");
      setExpMerchant("");
      setExpNotes("");
    } catch (err) {
      Alert.alert(
        "Could not add expense",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsAddingExpense(false);
    }
  };

  const handleAttachReceipt = async (expenseId: Id<"tripLogExpenses">) => {
    if (!detail) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission required",
        "Allow photo library access to upload a receipt photo.",
      );
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.[0]) return;

    const asset = picked.assets[0];
    const fileName = asset.fileName || `receipt-${Date.now()}.jpg`;
    const contentType = asset.mimeType || "image/jpeg";

    setUploadingExpenseId(expenseId);
    try {
      const { key, url } = await createReceiptUploadUrl({
        tripLogId: detail._id,
        expenseId,
        fileName,
        contentType,
      });
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const uploadRes = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: blob,
      });
      if (!uploadRes.ok) {
        throw new Error("Receipt upload failed.");
      }
      await attachReceipt({
        expenseId,
        key,
        fileName,
        contentType,
        sizeBytes: blob.size || asset.fileSize || 0,
      });
      Alert.alert("Receipt attached", "Receipt photo uploaded.");
    } catch (err) {
      Alert.alert(
        "Upload failed",
        err instanceof Error ? err.message : "Could not attach receipt.",
      );
    } finally {
      setUploadingExpenseId(null);
    }
  };

  const handleToggleCompleted = async () => {
    if (!detail) return;
    setIsTogglingStatus(true);
    try {
      if (detail.status === "completed") {
        await reopen({ tripLogId: detail._id });
        Alert.alert("Reopened", "Trip log is back in draft status.");
      } else {
        await markCompleted({ tripLogId: detail._id });
        Alert.alert("Completed", "Trip log marked as completed.");
      }
    } catch (err) {
      Alert.alert(
        "Could not update status",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsTogglingStatus(false);
    }
  };

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        className="flex-row items-center gap-1.5 self-start active:opacity-70"
      >
        <ArrowLeft size={18} color={THEME.light.foreground} />
        <Text className="text-sm font-semibold">More Menu</Text>
      </Pressable>

      <ScreenHeader
        eyebrow="Fleet Operations"
        title="Trip Logs & Mileage"
        description="Log mileage, add fuel or supply expenses, and attach receipt photos."
      />

      <View className="flex-row flex-wrap gap-2">
        <Button size="sm" onPress={() => setManualOpen(true)}>
          <Text className="text-xs font-bold text-primary-foreground">
            + Manual Log
          </Text>
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isExporting}
          onPress={handleExportCsv}
        >
          <Text className="text-xs font-semibold">
            {isExporting ? "Exporting..." : "Export Month CSV"}
          </Text>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onPress={() =>
            void backfillDrafts({})
              .then(() => Alert.alert("Synced", "Completed appointments synced to trip logs."))
              .catch((e) => Alert.alert("Error", e.message))
          }
        >
          <Text className="text-xs font-semibold">Sync Completed</Text>
        </Button>
      </View>

      {tripLogs?.length ? (
        <View className="gap-3">
          {tripLogs.map((log: any) => {
            const miles = log.mileage?.finalMiles ?? log.milesDriven;
            return (
              <Card key={log._id} className="border border-border">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedId(log._id)}
                  className="p-4 active:bg-secondary/40"
                >
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 gap-0.5">
                      <Text className="font-bold text-base">
                        {log.appointment?.customerName ||
                          log.businessPurpose ||
                          "Trip Log"}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {log.logDate}
                      </Text>
                    </View>
                    <Badge
                      variant={log.status === "completed" ? "success" : "warning"}
                      size="sm"
                      label={log.status}
                    />
                  </View>

                  <View className="mt-3 flex-row items-center justify-between border-t border-border pt-2.5">
                    <View className="flex-row items-center gap-1.5">
                      <Navigation size={14} color={THEME.light.mutedForeground} />
                      <Text className="text-xs text-muted-foreground">
                        {miles ? `${miles} miles` : "Tap to log mileage"}
                      </Text>
                    </View>
                    {log.totalExpensesCents ? (
                      <Text className="text-xs font-semibold text-accent">
                        ${(log.totalExpensesCents / 100).toFixed(2)} expenses
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              </Card>
            );
          })}
        </View>
      ) : (
        <EmptyState
          title="No trip logs"
          description="Trip logs generated for completed appointments will be tracked here."
        />
      )}

      {/* Trip Log Detail Modal */}
      <Modal
        visible={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
        title="Trip Log Details"
      >
        {detail ? (
          <ScrollView className="max-h-[500px]">
            <View className="gap-4 pb-2">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold">{detail.logDate}</Text>
                <Badge
                  size="sm"
                  variant={detail.status === "completed" ? "success" : "warning"}
                  label={detail.status}
                />
              </View>

              {/* Draft Mileage & Purpose */}
              <View className="gap-2.5 rounded-xl border border-border p-3">
                <Input
                  label="Business Purpose"
                  value={purpose}
                  onChangeText={setPurpose}
                  editable={isDraft}
                  placeholder="Mobile detailing appointment"
                />
                <Input
                  label="Final Miles"
                  value={manualMiles}
                  onChangeText={setManualMiles}
                  editable={isDraft}
                  keyboardType="decimal-pad"
                  placeholder="0.0"
                />
                {isDraft ? (
                  <View className="flex-row gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onPress={handleSaveDraft}
                      disabled={isSavingDraft}
                    >
                      <Text className="text-xs font-semibold">Save Draft</Text>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onPress={handleCalculateRoute}
                      disabled={isCalculatingRoute}
                    >
                      <Text className="text-xs font-semibold">
                        {isCalculatingRoute ? "Calculating..." : "Calc Route"}
                      </Text>
                    </Button>
                  </View>
                ) : null}
              </View>

              {/* Expense Lines */}
              <View className="gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Expenses ({detail.expenses?.length ?? 0})
                </Text>

                {detail.expenses?.map((exp: any) => (
                  <View
                    key={exp._id}
                    className="gap-2 rounded-xl border border-border p-3"
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1">
                        <Text className="text-sm font-bold">
                          {exp.category}
                          {exp.merchant ? ` · ${exp.merchant}` : ""}
                        </Text>
                        {exp.notes ? (
                          <Text className="text-xs text-muted-foreground">
                            {exp.notes}
                          </Text>
                        ) : null}
                      </View>
                      <Text className="text-sm font-bold">
                        ${((exp.amountCents ?? 0) / 100).toFixed(2)}
                      </Text>
                    </View>

                    <View className="flex-row flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={uploadingExpenseId === exp._id}
                        className="flex-row items-center gap-1.5"
                        onPress={() => void handleAttachReceipt(exp._id)}
                      >
                        <Camera size={13} color={THEME.light.foreground} />
                        <Text className="text-xs font-semibold">
                          {uploadingExpenseId === exp._id
                            ? "Uploading..."
                            : `Receipt (${exp.receipts?.length ?? 0})`}
                        </Text>
                      </Button>

                      {exp.receipts?.length ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onPress={() =>
                            void removeReceipt({
                              expenseId: exp._id,
                              key: exp.receipts[exp.receipts.length - 1].key,
                            })
                          }
                        >
                          <Text className="text-xs text-destructive">
                            Remove Last Receipt
                          </Text>
                        </Button>
                      ) : null}

                      {isDraft ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onPress={() =>
                            void deleteExpenseLine({ expenseId: exp._id })
                          }
                        >
                          <Trash2 size={13} color="#ffffff" />
                        </Button>
                      ) : null}
                    </View>
                  </View>
                ))}

                {isDraft ? (
                  <View className="gap-2 rounded-xl border border-dashed border-border p-3">
                    <Text className="text-xs font-bold">Add Expense</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View className="flex-row gap-1.5">
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <Pressable
                            key={cat}
                            onPress={() => setExpCategory(cat)}
                            className={`rounded-full border px-3 py-1 ${
                              expCategory === cat
                                ? "border-accent bg-accent/15"
                                : "border-border bg-card"
                            }`}
                          >
                            <Text
                              className={`text-xs font-semibold ${
                                expCategory === cat
                                  ? "text-accent"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {cat}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </ScrollView>
                    <View className="flex-row gap-2">
                      <Input
                        value={expAmount}
                        onChangeText={setExpAmount}
                        placeholder="Amount ($)"
                        keyboardType="decimal-pad"
                        className="flex-1"
                      />
                      <Input
                        value={expMerchant}
                        onChangeText={setExpMerchant}
                        placeholder="Merchant"
                        className="flex-1"
                      />
                    </View>
                    <Input
                      value={expNotes}
                      onChangeText={setExpNotes}
                      placeholder="Notes (optional)"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={handleAddExpense}
                      disabled={isAddingExpense || !expAmount.trim()}
                      className="flex-row items-center justify-center gap-1.5"
                    >
                      <Plus size={14} color={THEME.light.foreground} />
                      <Text className="text-xs font-semibold">Add Expense</Text>
                    </Button>
                  </View>
                ) : null}
              </View>

              {/* Complete / Reopen */}
              <Button
                onPress={handleToggleCompleted}
                disabled={isTogglingStatus}
                variant={isDraft ? "default" : "outline"}
                className="flex-row items-center justify-center gap-2"
              >
                {isDraft ? (
                  <CheckCircle2 size={15} color="#ffffff" />
                ) : (
                  <RotateCcw size={15} color={THEME.light.foreground} />
                )}
                <Text
                  className={`font-bold ${
                    isDraft ? "text-primary-foreground" : "text-foreground"
                  }`}
                >
                  {isDraft ? "Mark Completed" : "Reopen Draft"}
                </Text>
              </Button>
            </View>
          </ScrollView>
        ) : (
          <View className="items-center gap-2 py-8">
            <FileText size={26} color={THEME.light.mutedForeground} />
            <Text className="text-sm text-muted-foreground">
              Loading trip log...
            </Text>
          </View>
        )}
      </Modal>

      {/* Manual Trip Log Modal */}
      <Modal
        visible={manualOpen}
        onClose={() => setManualOpen(false)}
        title="New Manual Trip Log"
      >
        <View className="gap-3">
          <Input label="Date (YYYY-MM-DD)" value={mDate} onChangeText={setMDate} />
          <Input label="Business Purpose" value={mPurpose} onChangeText={setMPurpose} placeholder="Supply pickup, client visit" />
          <Input label="Start Address" value={mStartAddr} onChangeText={setMStartAddr} placeholder="Origin address" />
          <Input label="Stop Address" value={mStopAddr} onChangeText={setMStopAddr} placeholder="Destination address" />
          <Input label="Miles (optional)" value={mMiles} onChangeText={setMMiles} keyboardType="decimal-pad" placeholder="0" />
          <Button onPress={handleCreateManualDraft} disabled={isCreatingManual}>
            <Text className="font-bold text-primary-foreground">
              {isCreatingManual ? "Creating..." : "Create Draft"}
            </Text>
          </Button>
        </View>
      </Modal>
    </Screen>
  );
}
