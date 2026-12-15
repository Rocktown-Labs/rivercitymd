import * as React from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Gift,
  Mail,
  Plus,
  Printer,
  Send,
  Trash2,
} from "lucide-react-native";

import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import { EmptyState } from "@/components/empty-state";
import { GiftCardVisual } from "@/components/gift-cards/gift-card-visual";
import { Screen, ScreenHeader } from "@/components/screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

const SITE_URL = "https://rivercitymd.com";
const PRESETS = [100, 200, 300, 400, 500];
const STATUS_FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "pending_payment", label: "Pending" },
  { key: "depleted", label: "Used" },
  { key: "voided", label: "Voided" },
] as const;

export default function AdminGiftCardsScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [viewTab, setViewTab] = React.useState<"cards" | "dormant" | "reconciliation">("cards");
  const [asOf] = React.useState(() => Date.now());
  const ytdStart = React.useMemo(
    () => new Date(new Date().getFullYear(), 0, 1).getTime(),
    [],
  );
  const stats = useQuery(api.giftCards.getAdminStats, isAdmin ? {} : "skip");
  const cards = useQuery(
    api.giftCards.listAdmin,
    isAdmin ? { status: statusFilter, search: search.trim() || undefined } : "skip",
  );
  const dormant = useQuery(
    api.giftCards.listDormant,
    isAdmin && viewTab === "dormant" ? { asOf } : "skip",
  );
  const reconciliation = useQuery(
    api.giftCards.getLiabilityReconciliation,
    isAdmin && viewTab === "reconciliation" ? { from: ytdStart, to: asOf } : "skip",
  );
  const ledger = useQuery(
    api.giftCards.listLedgerTransactions,
    isAdmin && viewTab === "reconciliation" ? { from: ytdStart, to: asOf } : "skip",
  );
  const customers = useQuery(api.users.list, isAdmin ? {} : "skip");

  const [selectedId, setSelectedId] = React.useState<Id<"giftCards"> | null>(null);
  const detail = useQuery(
    api.giftCards.getAdminDetail,
    isAdmin && selectedId ? { giftCardId: selectedId } : "skip",
  );

  // Mutations & actions
  const createAdminSale = useAction(api.giftCards.createAdminSale);
  const resendEmail = useAction(api.giftCards.resendGiftCardEmail);
  const markCashPaid = useMutation(api.giftCards.markCashPaid);
  const adjustBalance = useMutation(api.giftCards.adjustGiftCardBalance);
  const assignCustomer = useMutation(api.giftCards.assignGiftCardToCustomer);
  const voidCard = useMutation(api.giftCards.voidGiftCard);
  const writeOffCard = useMutation(api.giftCards.writeOffGiftCard);
  const reinstateCard = useMutation(api.giftCards.reinstateGiftCard);

  // Sell modal state
  const [sellOpen, setSellOpen] = React.useState(false);
  const [sellAmount, setSellAmount] = React.useState(100);
  const [sellCustom, setSellCustom] = React.useState("");
  const [sellPayment, setSellPayment] = React.useState<"stripe" | "cash">("stripe");
  const [sellDelivery, setSellDelivery] = React.useState<"email" | "print">("email");
  const [purchaserName, setPurchaserName] = React.useState("");
  const [purchaserEmail, setPurchaserEmail] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [recipientEmail, setRecipientEmail] = React.useState("");
  const [sellMessage, setSellMessage] = React.useState("");
  const [sellPin, setSellPin] = React.useState("");
  const [isSelling, setIsSelling] = React.useState(false);

  // Detail action states
  const [adjustDelta, setAdjustDelta] = React.useState("");
  const [adjustNote, setAdjustNote] = React.useState("");
  const [customerSearch, setCustomerSearch] = React.useState("");
  const [isMutating, setIsMutating] = React.useState(false);

  const resolvedSellAmount = sellCustom.trim() ? Number(sellCustom) : sellAmount;

  const handleSell = async () => {
    if (
      !Number.isFinite(resolvedSellAmount) ||
      resolvedSellAmount < 100 ||
      resolvedSellAmount > 1000 ||
      resolvedSellAmount % 100 !== 0
    ) {
      Alert.alert("Invalid amount", "Choose $100–$1,000 in $100 increments.");
      return;
    }
    if (!purchaserName.trim()) {
      Alert.alert("Missing purchaser", "Enter the purchaser's name.");
      return;
    }
    if (sellDelivery === "email" && !recipientEmail.trim()) {
      Alert.alert("Missing email", "Enter the recipient's email or choose Print.");
      return;
    }
    if (sellPin.trim() && !/^\d{4}$/.test(sellPin.trim())) {
      Alert.alert("Invalid PIN", "PIN must be exactly 4 digits.");
      return;
    }

    setIsSelling(true);
    try {
      const result = await createAdminSale({
        amount: resolvedSellAmount,
        deliveryMethod: sellDelivery,
        paymentMethod: sellPayment,
        purchaserName: purchaserName.trim(),
        purchaserEmail: purchaserEmail.trim() || undefined,
        recipientName: recipientName.trim() || undefined,
        recipientEmail:
          sellDelivery === "email" ? recipientEmail.trim() : undefined,
        message: sellMessage.trim() || undefined,
        pin: sellPin.trim() || undefined,
        origin: SITE_URL,
      });

      setSellOpen(false);
      setPurchaserName("");
      setPurchaserEmail("");
      setRecipientName("");
      setRecipientEmail("");
      setSellMessage("");
      setSellPin("");
      setSellCustom("");

      if (result.url) {
        Alert.alert(
          "Payment link ready",
          "Open the Stripe checkout link or share it with the customer.",
          [
            { text: "Close", style: "cancel" },
            {
              text: "Open Link",
              onPress: () => Linking.openURL(result.url!),
            },
          ],
        );
      } else {
        Alert.alert(
          "Gift card issued",
          result.code ? `Code: ${result.code}` : "Gift card created and active.",
        );
      }
    } catch (err) {
      Alert.alert(
        "Could not create gift card",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsSelling(false);
    }
  };

  const handleAdjust = async () => {
    if (!selectedId) return;
    const num = Number(adjustDelta);
    if (!Number.isFinite(num) || num === 0 || !adjustNote.trim()) {
      Alert.alert("Missing details", "Enter a non-zero amount and a reason.");
      return;
    }
    setIsMutating(true);
    try {
      await adjustBalance({
        giftCardId: selectedId,
        amount: num,
        note: adjustNote.trim(),
      });
      setAdjustDelta("");
      setAdjustNote("");
      Alert.alert("Balance adjusted", "The gift card balance was updated.");
    } catch (err) {
      Alert.alert(
        "Could not adjust balance",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleVoid = () => {
    if (!selectedId) return;
    Alert.alert(
      "Void gift card?",
      "This permanently disables any remaining balance on the card.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Void Card",
          style: "destructive",
          onPress: async () => {
            setIsMutating(true);
            try {
              await voidCard({ giftCardId: selectedId, reason: "Voided by admin on mobile" });
              Alert.alert("Gift card voided", "The card has been disabled.");
            } catch (err) {
              Alert.alert(
                "Could not void card",
                err instanceof Error ? err.message : "Try again.",
              );
            } finally {
              setIsMutating(false);
            }
          },
        },
      ],
    );
  };

  const matchingCustomers = React.useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q || !customers) return [];
    return customers
      .filter(
        (u: any) =>
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q),
      )
      .slice(0, 4);
  }, [customerSearch, customers]);

  return (
    <Screen>
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          className="flex-row items-center gap-1.5 active:opacity-70"
        >
          <ArrowLeft size={18} color={THEME.light.foreground} />
          <Text className="text-sm font-semibold">More Menu</Text>
        </Pressable>

        <Button
          size="sm"
          onPress={() => setSellOpen(true)}
          className="flex-row items-center gap-1.5"
        >
          <Plus size={14} color="#ffffff" />
          <Text className="text-xs font-bold text-primary-foreground">
            Sell Card
          </Text>
        </Button>
      </View>

      <ScreenHeader
        eyebrow="Administration"
        title="Gift Cards"
        description="Issue gift cards by Stripe link or cash, track liability, and manage balances."
      />

      {/* Stats */}
      {stats ? (
        <View className="flex-row gap-2.5">
          <Card className="flex-1 border border-border">
            <CardContent className="p-3.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Active Liability
              </Text>
              <Text className="mt-1 text-xl font-bold">
                ${(stats.outstanding ?? 0).toFixed(0)}
              </Text>
            </CardContent>
          </Card>
          <Card className="flex-1 border border-border">
            <CardContent className="p-3.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Sold This Month
              </Text>
              <Text className="mt-1 text-xl font-bold">
                ${(stats.soldThisMonth ?? 0).toFixed(0)}
              </Text>
            </CardContent>
          </Card>
          <Card className="flex-1 border border-border">
            <CardContent className="p-3.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Active
              </Text>
              <Text className="mt-1 text-xl font-bold">
                {stats.activeCount ?? 0}
              </Text>
            </CardContent>
          </Card>
        </View>
      ) : null}

      {/* View Switcher: Cards / Dormant / Reconciliation */}
      <View className="flex-row rounded-2xl bg-secondary p-1">
        {(
          [
            { key: "cards", label: "All Cards" },
            { key: "dormant", label: "Dormant" },
            { key: "reconciliation", label: "Accounting" },
          ] as const
        ).map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setViewTab(t.key)}
            className={`flex-1 items-center rounded-xl py-2 ${
              viewTab === t.key ? "bg-card shadow-sm" : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                viewTab === t.key ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {viewTab === "dormant" ? (
        dormant?.length ? (
          <View className="gap-3">
            {dormant.map((row: any) => (
              <Card key={row._id} className="border border-border">
                <CardContent className="gap-2.5 p-4">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1">
                      <Text className="text-sm font-bold">
                        {row.recipientName || row.purchaserName} · ends {row.codeLast4}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        Balance: ${(row.balance ?? 0).toFixed(2)}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onPress={() =>
                        void writeOffCard({
                          giftCardId: row._id,
                          type: "breakage",
                          note: "Dormant breakage write-off from mobile",
                        })
                          .then(() => Alert.alert("Written off", "Recorded as breakage."))
                          .catch((e) => Alert.alert("Error", e.message))
                      }
                    >
                      <Text className="text-xs font-semibold">Write Off Breakage</Text>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onPress={() =>
                        void writeOffCard({
                          giftCardId: row._id,
                          type: "escheatment",
                          note: "Dormant escheatment from mobile",
                        })
                          .then(() => Alert.alert("Recorded", "Recorded as escheatment."))
                          .catch((e) => Alert.alert("Error", e.message))
                      }
                    >
                      <Text className="text-xs font-semibold">Escheat</Text>
                    </Button>
                  </View>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : (
          <EmptyState
            title="No dormant cards"
            description="Cards inactive past the dormancy threshold appear here."
          />
        )
      ) : viewTab === "reconciliation" ? (
        <View className="gap-3">
          {reconciliation ? (
            <Card className="border border-border">
              <CardContent className="gap-2 p-4">
                <Text className="text-sm font-bold">YTD Liability Roll-Forward</Text>
                <Text className="text-xs text-muted-foreground">
                  Opening: ${(reconciliation.opening ?? 0).toFixed(2)} ·
                  Issued: +${(reconciliation.issued ?? 0).toFixed(2)} ·
                  Redeemed: -${Math.abs(reconciliation.redeemed ?? 0).toFixed(2)}
                </Text>
                <Text className="text-sm font-bold text-accent">
                  Closing Liability: ${(reconciliation.closing ?? 0).toFixed(2)}
                </Text>
              </CardContent>
            </Card>
          ) : null}
          {ledger?.length ? (
            <View className="gap-2">
              {ledger.slice(0, 20).map((tx: any) => (
                <View
                  key={tx._id}
                  className="flex-row items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-xs font-bold capitalize">
                      {tx.type} · ends {tx.codeLast4 || "—"}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleDateString()}
                      {tx.note ? ` · ${tx.note}` : ""}
                    </Text>
                  </View>
                  <Text
                    className={`text-xs font-bold ${
                      tx.amount < 0 ? "text-destructive" : "text-emerald-600"
                    }`}
                  >
                    {tx.amount < 0 ? "-" : "+"}${Math.abs(tx.amount).toFixed(2)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <EmptyState
              title="No ledger entries"
              description="YTD gift card accounting transactions appear here."
            />
          )}
        </View>
      ) : null}

      {/* Search & Status Filter */}
      {viewTab === "cards" ? (
      <>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search by purchaser, recipient, or last 4"
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="flex-row gap-2">
          {STATUS_FILTERS.map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setStatusFilter(f.key)}
              className={`rounded-full border px-3.5 py-1.5 ${
                statusFilter === f.key
                  ? "border-accent bg-accent/15"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  statusFilter === f.key ? "text-accent" : "text-muted-foreground"
                }`}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {/* Cards List */}
      {cards?.length ? (
        <View className="gap-3">
          {cards.map((card: any) => (
            <Card key={card._id} className="border border-border">
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedId(card._id)}
                className="p-4 active:bg-secondary/40"
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-base font-bold">
                      {card.recipientName || card.purchaserName}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      From {card.purchaserName} · ends {card.codeLast4}
                    </Text>
                  </View>
                  <View className="items-end gap-1">
                    <Text className="text-base font-bold">
                      ${(card.balance ?? 0).toFixed(2)}
                    </Text>
                    <Badge
                      size="sm"
                      variant={
                        card.status === "active"
                          ? "success"
                          : card.status === "voided"
                            ? "destructive"
                            : card.status === "pending_payment"
                              ? "warning"
                              : "secondary"
                      }
                      label={card.status}
                    />
                  </View>
                </View>
              </Pressable>
            </Card>
          ))}
        </View>
      ) : (
        <EmptyState
          title="No gift cards found"
          description="Sell a gift card or adjust your search filter."
        />
      )}
      </>
      ) : null}

      {/* Sell Gift Card Modal */}
      <Modal
        visible={sellOpen}
        onClose={() => setSellOpen(false)}
        title="Sell a Gift Card"
        description="Issue via Stripe payment link or record an in-person cash sale."
      >
        <ScrollView className="max-h-[460px]">
          <View className="gap-3 pb-2">
            <View className="flex-row gap-2">
              <Button
                variant={sellPayment === "stripe" ? "default" : "outline"}
                size="sm"
                className="flex-1 flex-row items-center justify-center gap-1.5"
                onPress={() => setSellPayment("stripe")}
              >
                <CreditCard
                  size={14}
                  color={sellPayment === "stripe" ? "#fff" : THEME.light.foreground}
                />
                <Text
                  className={`text-xs font-bold ${
                    sellPayment === "stripe" ? "text-white" : "text-foreground"
                  }`}
                >
                  Stripe Link
                </Text>
              </Button>
              <Button
                variant={sellPayment === "cash" ? "default" : "outline"}
                size="sm"
                className="flex-1 flex-row items-center justify-center gap-1.5"
                onPress={() => setSellPayment("cash")}
              >
                <Banknote
                  size={14}
                  color={sellPayment === "cash" ? "#fff" : THEME.light.foreground}
                />
                <Text
                  className={`text-xs font-bold ${
                    sellPayment === "cash" ? "text-white" : "text-foreground"
                  }`}
                >
                  Cash
                </Text>
              </Button>
            </View>

            <View className="flex-row gap-2">
              <Button
                variant={sellDelivery === "email" ? "default" : "outline"}
                size="sm"
                className="flex-1 flex-row items-center justify-center gap-1.5"
                onPress={() => setSellDelivery("email")}
              >
                <Mail
                  size={14}
                  color={sellDelivery === "email" ? "#fff" : THEME.light.foreground}
                />
                <Text
                  className={`text-xs font-bold ${
                    sellDelivery === "email" ? "text-white" : "text-foreground"
                  }`}
                >
                  Email
                </Text>
              </Button>
              <Button
                variant={sellDelivery === "print" ? "default" : "outline"}
                size="sm"
                className="flex-1 flex-row items-center justify-center gap-1.5"
                onPress={() => setSellDelivery("print")}
              >
                <Printer
                  size={14}
                  color={sellDelivery === "print" ? "#fff" : THEME.light.foreground}
                />
                <Text
                  className={`text-xs font-bold ${
                    sellDelivery === "print" ? "text-white" : "text-foreground"
                  }`}
                >
                  Print
                </Text>
              </Button>
            </View>

            <View className="flex-row flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    setSellAmount(p);
                    setSellCustom("");
                  }}
                  className={`rounded-xl border px-3 py-2 ${
                    !sellCustom && sellAmount === p
                      ? "border-[#c9a227] bg-[#c9a227]/15"
                      : "border-border bg-card"
                  }`}
                >
                  <Text className="text-xs font-bold">${p}</Text>
                </Pressable>
              ))}
            </View>

            <Input
              label="Custom Amount ($100–$1,000)"
              value={sellCustom}
              onChangeText={setSellCustom}
              keyboardType="number-pad"
              placeholder="Optional custom $100 increment"
            />
            <Input
              label="Purchaser Name"
              value={purchaserName}
              onChangeText={setPurchaserName}
              placeholder="Full name"
            />
            <Input
              label="Purchaser Email (optional)"
              value={purchaserEmail}
              onChangeText={setPurchaserEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="purchaser@example.com"
            />
            <Input
              label="Recipient Name (optional)"
              value={recipientName}
              onChangeText={setRecipientName}
              placeholder="Recipient name"
            />
            {sellDelivery === "email" ? (
              <Input
                label="Recipient Email"
                value={recipientEmail}
                onChangeText={setRecipientEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="recipient@example.com"
              />
            ) : null}
            <Input
              label="Message (optional)"
              value={sellMessage}
              onChangeText={setSellMessage}
              placeholder="Short personal note"
            />
            <Input
              label="4-Digit PIN (optional)"
              value={sellPin}
              onChangeText={(v) => setSellPin(v.replace(/\D/g, "").slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="Optional PIN"
            />
            <Button onPress={handleSell} disabled={isSelling}>
              <Text className="font-bold text-primary-foreground">
                {isSelling
                  ? "Creating..."
                  : `Issue $${Number.isFinite(resolvedSellAmount) ? resolvedSellAmount : 0} Gift Card`}
              </Text>
            </Button>
          </View>
        </ScrollView>
      </Modal>

      {/* Card Detail Modal */}
      <Modal
        visible={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setAdjustDelta("");
          setAdjustNote("");
          setCustomerSearch("");
        }}
        title="Gift Card Details"
      >
        {detail ? (
          <ScrollView className="max-h-[480px]">
            <View className="gap-4 pb-2">
              <GiftCardVisual
                amount={detail.amount}
                balance={detail.balance}
                code={detail.code}
                codeLast4={detail.codeLast4}
                recipientName={detail.recipientName}
                purchaserName={detail.purchaserName}
                message={detail.message}
                status={detail.status}
                compact
              />

              <View className="flex-row flex-wrap gap-2">
                {detail.status === "pending_payment" ? (
                  <Button
                    size="sm"
                    onPress={async () => {
                      setIsMutating(true);
                      try {
                        await markCashPaid({ giftCardId: detail._id });
                        Alert.alert("Marked paid", "Gift card is now active.");
                      } catch (err) {
                        Alert.alert(
                          "Error",
                          err instanceof Error ? err.message : "Failed",
                        );
                      } finally {
                        setIsMutating(false);
                      }
                    }}
                    disabled={isMutating}
                  >
                    <Text className="text-xs font-bold text-primary-foreground">
                      Mark Cash Paid
                    </Text>
                  </Button>
                ) : null}

                {detail.recipientEmail ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isMutating}
                    className="flex-row items-center gap-1.5"
                    onPress={async () => {
                      setIsMutating(true);
                      try {
                        await resendEmail({
                          giftCardId: detail._id,
                          audience: "recipient",
                        });
                        Alert.alert("Email resent", "Delivery email was sent.");
                      } catch (err) {
                        Alert.alert(
                          "Error",
                          err instanceof Error ? err.message : "Failed",
                        );
                      } finally {
                        setIsMutating(false);
                      }
                    }}
                  >
                    <Send size={13} color={THEME.light.foreground} />
                    <Text className="text-xs font-semibold">Resend Email</Text>
                  </Button>
                ) : null}

                <Button
                  size="sm"
                  variant="outline"
                  className="flex-row items-center gap-1.5"
                  onPress={() =>
                    Linking.openURL(
                      `${SITE_URL}/gift-cards/print/${detail.accessToken}`,
                    )
                  }
                >
                  <Printer size={13} color={THEME.light.foreground} />
                  <Text className="text-xs font-semibold">Print View</Text>
                </Button>

                {detail.status !== "voided" ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isMutating}
                    className="flex-row items-center gap-1.5"
                    onPress={handleVoid}
                  >
                    <Trash2 size={13} color="#ffffff" />
                    <Text className="text-xs font-bold text-white">Void</Text>
                  </Button>
                ) : null}

                {detail.status === "depleted" && (detail.amount ?? 0) > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isMutating}
                    onPress={() =>
                      void reinstateCard({
                        giftCardId: detail._id,
                        amount: detail.amount,
                        note: "Reinstated from mobile admin",
                      })
                        .then(() => Alert.alert("Reinstated", "Balance restored."))
                        .catch((e) => Alert.alert("Error", e.message))
                    }
                  >
                    <Text className="text-xs font-semibold">Reinstate</Text>
                  </Button>
                ) : null}
              </View>

              {/* Adjust Balance */}
              {detail.status === "active" ||
              detail.status === "depleted" ? (
                <View className="gap-2 rounded-xl border border-border p-3">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Adjust Balance
                  </Text>
                  <View className="flex-row gap-2">
                    <Input
                      value={adjustDelta}
                      onChangeText={setAdjustDelta}
                      placeholder="+25 or -25"
                      keyboardType="numbers-and-punctuation"
                      className="flex-1"
                    />
                    <Input
                      value={adjustNote}
                      onChangeText={setAdjustNote}
                      placeholder="Reason"
                      className="flex-1"
                    />
                  </View>
                  <Button
                    size="sm"
                    variant="outline"
                    onPress={handleAdjust}
                    disabled={isMutating}
                  >
                    <Text className="text-xs font-semibold">Apply Adjustment</Text>
                  </Button>
                </View>
              ) : null}

              {/* Assign Customer */}
              <View className="gap-2 rounded-xl border border-border p-3">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Assign to Customer
                </Text>
                <Input
                  value={customerSearch}
                  onChangeText={setCustomerSearch}
                  placeholder="Search customer by name or email"
                />
                {matchingCustomers.map((u: any) => (
                  <Pressable
                    key={u._id}
                    onPress={async () => {
                      setIsMutating(true);
                      try {
                        await assignCustomer({
                          giftCardId: detail._id,
                          userId: u._id,
                        });
                        setCustomerSearch("");
                        Alert.alert("Assigned", `Assigned to ${u.name || u.email}.`);
                      } catch (err) {
                        Alert.alert(
                          "Error",
                          err instanceof Error ? err.message : "Failed",
                        );
                      } finally {
                        setIsMutating(false);
                      }
                    }}
                    className="rounded-lg bg-secondary/50 px-3 py-2 active:bg-secondary"
                  >
                    <Text className="text-xs font-semibold">
                      {u.name || "Customer"} · {u.email}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Activity */}
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Activity ({detail.transactions?.length ?? 0})
                </Text>
                {detail.transactions?.length ? (
                  detail.transactions.map((tx: any) => (
                    <View
                      key={tx._id}
                      className="flex-row items-center justify-between rounded-lg border border-border px-3 py-2"
                    >
                      <View className="flex-1 pr-2">
                        <Text className="text-xs font-semibold capitalize">
                          {tx.type}
                        </Text>
                        <Text className="text-[11px] text-muted-foreground">
                          {new Date(tx.createdAt).toLocaleDateString()}
                          {tx.note ? ` · ${tx.note}` : ""}
                        </Text>
                      </View>
                      <Text
                        className={`text-xs font-bold ${
                          tx.amount < 0 ? "text-destructive" : "text-emerald-600"
                        }`}
                      >
                        {tx.amount < 0 ? "-" : "+"}$
                        {Math.abs(tx.amount).toFixed(2)}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text className="text-xs text-muted-foreground">
                    No activity yet.
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>
        ) : (
          <View className="items-center gap-2 py-8">
            <Gift size={26} color={THEME.light.mutedForeground} />
            <Text className="text-sm text-muted-foreground">Loading card...</Text>
          </View>
        )}
      </Modal>
    </Screen>
  );
}
