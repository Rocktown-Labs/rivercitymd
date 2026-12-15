import * as React from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  Gift,
  History,
  Printer,
  Sparkles,
  Tag,
} from "lucide-react-native";

import { api } from "@rivercitymd/backend/convex/_generated/api";
import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";
import { EmptyState } from "@/components/empty-state";
import { GiftCardVisual } from "@/components/gift-cards/gift-card-visual";
import { ProfilePortalNav } from "@/components/profile-portal-nav";
import { Screen, ScreenHeader } from "@/components/screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

const SITE_URL = "https://rivercitymd.com";

type WalletCard = {
  _id: Id<"giftCards">;
  status: string;
  amount: number;
  balance: number;
  availableBalance: number;
  codeLast4: string;
  pinRequired: boolean;
  deliveryMethod: "self" | "email" | "print";
  purchaserName: string;
  recipientName?: string;
  recipientEmailMasked?: string;
  message?: string;
  claimed: boolean;
  accessToken: string;
};

export default function GiftCardsWalletScreen() {
  const wallet = useQuery(api.giftCards.getMyGiftCards);
  const currentUser = useQuery(api.users.getCurrentUser);
  const claimPending = useMutation(api.giftCards.claimPendingForCurrentUser);
  const claimByCode = useAction(api.giftCards.claimByCode);
  const createPurchase = useAction(api.giftCards.createPurchase);

  const [buyOpen, setBuyOpen] = React.useState(false);
  const [buyAmount, setBuyAmount] = React.useState(100);
  const [buyDelivery, setBuyDelivery] = React.useState<"self" | "email" | "print">("email");
  const [buyRecipientName, setBuyRecipientName] = React.useState("");
  const [buyRecipientEmail, setBuyRecipientEmail] = React.useState("");
  const [buyMessage, setBuyMessage] = React.useState("");
  const [buyPin, setBuyPin] = React.useState("");
  const [isBuying, setIsBuying] = React.useState(false);

  const handleBuyGiftCard = async () => {
    const pName = currentUser?.name || "Customer";
    const pEmail = currentUser?.email || "";
    if (!pEmail) {
      Alert.alert("Missing email", "Add an email to your profile before purchasing.");
      return;
    }
    if (buyDelivery === "email" && !buyRecipientEmail.trim()) {
      Alert.alert("Recipient email", "Enter the recipient's email or pick Print/Self.");
      return;
    }
    if (buyPin.trim() && !/^\d{4}$/.test(buyPin.trim())) {
      Alert.alert("Invalid PIN", "PIN must be 4 digits.");
      return;
    }
    setIsBuying(true);
    try {
      const res = await createPurchase({
        amount: buyAmount,
        deliveryMethod: buyDelivery,
        purchaserName: pName,
        purchaserEmail: pEmail,
        recipientName:
          buyDelivery === "self" ? undefined : buyRecipientName.trim() || undefined,
        recipientEmail:
          buyDelivery === "email" ? buyRecipientEmail.trim() : undefined,
        message: buyMessage.trim() || undefined,
        pin: buyPin.trim() || undefined,
        origin: SITE_URL,
      });
      setBuyOpen(false);
      await Linking.openURL(res.url);
    } catch (err) {
      Alert.alert(
        "Could not start checkout",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsBuying(false);
    }
  };

  const [tab, setTab] = React.useState<"owned" | "purchased">("owned");
  const [code, setCode] = React.useState("");
  const [pin, setPin] = React.useState("");
  const [isClaiming, setIsClaiming] = React.useState(false);
  const [revealId, setRevealId] = React.useState<Id<"giftCards"> | null>(null);
  const [activityId, setActivityId] = React.useState<Id<"giftCards"> | null>(
    null,
  );

  React.useEffect(() => {
    void claimPending({}).catch(() => undefined);
  }, [claimPending]);

  const revealedCode = useQuery(
    api.giftCards.revealGiftCardCode,
    revealId ? { giftCardId: revealId } : "skip",
  );
  const activity = useQuery(
    api.giftCards.getMyGiftCardTransactions,
    activityId ? { giftCardId: activityId } : "skip",
  );

  const owned = (wallet?.owned ?? []) as WalletCard[];
  const purchased = (wallet?.purchased ?? []) as WalletCard[];
  const totalAvailable = owned.reduce(
    (sum, card) => sum + card.availableBalance,
    0,
  );

  const handleClaim = async () => {
    if (!code.trim()) {
      Alert.alert("Missing code", "Enter a gift card code to claim.");
      return;
    }
    setIsClaiming(true);
    try {
      await claimByCode({
        code: code.trim(),
        pin: pin.trim() || undefined,
      });
      setCode("");
      setPin("");
      Alert.alert("Gift card added", "It is now in your account and ready at checkout.");
    } catch (error) {
      Alert.alert(
        "Could not claim gift card",
        error instanceof Error ? error.message : "Check the code and PIN and try again.",
      );
    } finally {
      setIsClaiming(false);
    }
  };

  const activeList = tab === "owned" ? owned : purchased;

  return (
    <Screen>
      <ProfilePortalNav />
      <ScreenHeader
        eyebrow="Gift Cards"
        title="Gift Card Wallet"
        description="Track your available credit, redeem a code, or apply a card to your next detail."
      />

      {/* Obsidian & Gold Balance Hero */}
      <View
        className="overflow-hidden rounded-3xl border border-[#c9a227]/40 bg-[#141210] p-6"
      >
        <View className="flex-row items-start justify-between">
          <View className="flex-1 gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-[2px] text-[#c9a227]">
              Gift Card Balance
            </Text>
            <Text className="text-4xl font-bold text-white">
              ${totalAvailable.toFixed(2)}
            </Text>
            <Text className="text-xs leading-5 text-white/60">
              Use on any service or invoice. Any remaining balance stays on your card indefinitely.
            </Text>
          </View>
          <View className="h-11 w-11 items-center justify-center rounded-full bg-[#c9a227]/15">
            <Sparkles size={20} color="#c9a227" />
          </View>
        </View>

        <View className="mt-5 flex-row gap-2.5">
          <Button
            className="flex-1 flex-row items-center justify-center gap-2 bg-[#c9a227]"
            onPress={() => setBuyOpen(true)}
          >
            <Gift size={16} color="#141210" />
            <Text className="text-sm font-bold text-[#141210]">Buy a Gift Card</Text>
          </Button>
          <Button
            variant="outline"
            className="flex-1 flex-row items-center justify-center gap-2 border-white/25 bg-transparent"
            onPress={() => router.push("/book")}
          >
            <Text className="text-sm font-semibold text-white">Book a Detail</Text>
            <ArrowRight size={15} color="#ffffff" />
          </Button>
        </View>
      </View>

      {/* Redeem Form */}
      <Card className="border border-border">
        <CardContent className="gap-3 p-4">
          <View>
            <Text className="text-base font-bold">Redeem a Gift Card</Text>
            <Text className="text-xs text-muted-foreground">
              Enter your code to add its balance to your account.
            </Text>
          </View>
          <Input
            label="Gift Card Code"
            value={code}
            onChangeText={(val) => setCode(val.toUpperCase())}
            placeholder="RC-XXXX-XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Input
            label="4-Digit PIN (if required)"
            value={pin}
            onChangeText={(val) => setPin(val.replace(/\D/g, "").slice(0, 4))}
            placeholder="Optional PIN"
            keyboardType="number-pad"
            maxLength={4}
          />
          <Button
            onPress={handleClaim}
            disabled={isClaiming || !code.trim()}
            className="flex-row items-center justify-center gap-2"
          >
            <Tag size={15} color="#ffffff" />
            <Text className="font-bold text-primary-foreground">
              {isClaiming ? "Adding..." : "Add to My Account"}
            </Text>
          </Button>
        </CardContent>
      </Card>

      {/* Owned / Purchased Tabs */}
      <View className="flex-row rounded-2xl bg-secondary p-1">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "owned" }}
          onPress={() => setTab("owned")}
          className={`flex-1 items-center rounded-xl py-2.5 ${
            tab === "owned" ? "bg-card shadow-sm" : ""
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              tab === "owned" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            My Cards ({owned.length})
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "purchased" }}
          onPress={() => setTab("purchased")}
          className={`flex-1 items-center rounded-xl py-2.5 ${
            tab === "purchased" ? "bg-card shadow-sm" : ""
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              tab === "purchased" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            Purchased ({purchased.length})
          </Text>
        </Pressable>
      </View>

      {activeList.length ? (
        <View className="gap-4">
          {activeList.map((card) => (
            <Card key={card._id} className="border border-border">
              <CardContent className="gap-3 p-4">
                <GiftCardVisual
                  amount={card.amount}
                  balance={card.availableBalance}
                  codeLast4={card.codeLast4}
                  recipientName={card.recipientName}
                  purchaserName={card.purchaserName}
                  message={card.message}
                  status={card.status}
                  compact
                />
                <View className="flex-row items-center justify-between pt-1">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-sm font-bold">
                      {tab === "purchased"
                        ? card.recipientName ||
                          card.recipientEmailMasked ||
                          "Recipient"
                        : `$${card.availableBalance.toFixed(2)} available`}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Badge
                        size="sm"
                        variant={
                          card.status === "active"
                            ? "success"
                            : card.status === "voided"
                              ? "destructive"
                              : "secondary"
                        }
                        label={card.status}
                      />
                      <Text className="text-xs text-muted-foreground">
                        ends {card.codeLast4}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => setRevealId(card._id)}
                    >
                      <Gift size={14} color={THEME.light.foreground} />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => setActivityId(card._id)}
                    >
                      <History size={14} color={THEME.light.foreground} />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() =>
                        Linking.openURL(
                          `${SITE_URL}/gift-cards/print/${card.accessToken}`,
                        )
                      }
                    >
                      <Printer size={14} color={THEME.light.foreground} />
                    </Button>
                  </View>
                </View>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : (
        <EmptyState
          title={
            tab === "owned"
              ? "No gift cards yet"
              : "No gift cards purchased for others"
          }
          description={
            tab === "owned"
              ? "Buy a gift card or redeem a code above to see it here."
              : "Send a gift card by email or print one at home."
          }
        />
      )}

      {/* Buy Gift Card Modal */}
      <Modal
        visible={buyOpen}
        onClose={() => setBuyOpen(false)}
        title="Buy a Gift Card"
        description="Choose an amount and delivery method. Checkout opens securely via Stripe."
      >
        <ScrollView className="max-h-[460px]">
          <View className="gap-3 pb-2">
            <View className="flex-row flex-wrap gap-2">
              {[100, 200, 300, 400, 500].map((amt) => (
                <Pressable
                  key={amt}
                  onPress={() => setBuyAmount(amt)}
                  className={`rounded-xl border px-3.5 py-2 ${
                    buyAmount === amt
                      ? "border-[#c9a227] bg-[#c9a227]/15"
                      : "border-border bg-card"
                  }`}
                >
                  <Text className="text-xs font-bold">${amt}</Text>
                </Pressable>
              ))}
            </View>
            <View className="flex-row gap-1.5">
              {(
                [
                  { id: "email", label: "Email" },
                  { id: "print", label: "Print" },
                  { id: "self", label: "Myself" },
                ] as const
              ).map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => setBuyDelivery(opt.id)}
                  className={`flex-1 items-center rounded-xl border py-2 ${
                    buyDelivery === opt.id
                      ? "border-[#c9a227] bg-[#c9a227]/15"
                      : "border-border bg-card"
                  }`}
                >
                  <Text className="text-xs font-bold">{opt.label}</Text>
                </Pressable>
              ))}
            </View>
            {buyDelivery !== "self" ? (
              <Input
                label="Recipient Name (optional)"
                value={buyRecipientName}
                onChangeText={setBuyRecipientName}
                placeholder="Their name"
              />
            ) : null}
            {buyDelivery === "email" ? (
              <Input
                label="Recipient Email"
                value={buyRecipientEmail}
                onChangeText={setBuyRecipientEmail}
                placeholder="them@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            ) : null}
            <Input
              label="Personal Note (optional)"
              value={buyMessage}
              onChangeText={setBuyMessage}
              placeholder="Enjoy a spotless car!"
            />
            <Input
              label="4-Digit PIN (optional)"
              value={buyPin}
              onChangeText={(v) => setBuyPin(v.replace(/\D/g, "").slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="Optional PIN"
            />
            <Button onPress={handleBuyGiftCard} disabled={isBuying}>
              <Text className="font-bold text-primary-foreground">
                {isBuying ? "Starting checkout..." : `Continue to Stripe — $${buyAmount}`}
              </Text>
            </Button>
          </View>
        </ScrollView>
      </Modal>

      {/* Reveal Code Modal */}
      <Modal
        visible={Boolean(revealId)}
        onClose={() => setRevealId(null)}
        title="Gift Card Code"
        description="Keep this private. Anyone with the code can use the remaining balance."
      >
        <View className="rounded-xl border border-dashed border-border bg-secondary/50 p-4">
          <Text
            selectable
            className="text-center font-mono text-base font-bold tracking-widest"
          >
            {revealedCode ?? "Loading..."}
          </Text>
        </View>
      </Modal>

      {/* Activity Modal */}
      <Modal
        visible={Boolean(activityId)}
        onClose={() => setActivityId(null)}
        title="Gift Card Activity"
      >
        <ScrollView className="max-h-80">
          {activity?.length ? (
            <View className="gap-2">
              {activity.map((tx: any) => (
                <View
                  key={tx._id}
                  className="flex-row items-center justify-between rounded-xl border border-border px-3 py-2.5"
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-semibold capitalize">
                      {tx.type}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleDateString()}
                      {tx.note ? ` · ${tx.note}` : ""}
                    </Text>
                  </View>
                  <Text
                    className={`text-sm font-bold ${
                      tx.amount < 0 ? "text-destructive" : "text-emerald-600"
                    }`}
                  >
                    {tx.amount < 0 ? "-" : "+"}${Math.abs(tx.amount).toFixed(2)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text className="text-sm text-muted-foreground">
              No transactions yet.
            </Text>
          )}
        </ScrollView>
      </Modal>
    </Screen>
  );
}
