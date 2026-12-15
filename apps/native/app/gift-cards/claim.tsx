import * as React from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@clerk/expo";
import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2, LockKeyhole } from "lucide-react-native";

import { api } from "@rivercitymd/backend/convex/_generated/api";
import { GiftCardVisual } from "@/components/gift-cards/gift-card-visual";
import { Screen, ScreenHeader } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";

export default function GiftCardClaimScreen() {
  const params = useLocalSearchParams<{ token?: string; code?: string }>();
  const token = typeof params.token === "string" ? params.token : undefined;
  const initialCode = typeof params.code === "string" ? params.code : "";

  const { isLoaded, isSignedIn } = useAuth();
  const claimByToken = useMutation(api.giftCards.claimByToken);
  const claimByCode = useAction(api.giftCards.claimByCode);
  const context = useQuery(
    api.giftCards.getByClaimToken,
    token ? { token } : "skip",
  );

  const [code, setCode] = React.useState(initialCode);
  const [pin, setPin] = React.useState("");
  const [isClaiming, setIsClaiming] = React.useState(false);
  const [claimed, setClaimed] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const attempted = React.useRef(false);

  React.useEffect(() => {
    if (!token || !isLoaded || !isSignedIn) return;
    if (context?.claimedByCurrentUser) {
      setClaimed(true);
      return;
    }
    if (!context?.canClaim || attempted.current) return;
    attempted.current = true;
    setIsClaiming(true);
    void claimByToken({ token })
      .then(() => setClaimed(true))
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Could not claim this gift card.",
        );
      })
      .finally(() => setIsClaiming(false));
  }, [
    claimByToken,
    context?.canClaim,
    context?.claimedByCurrentUser,
    isLoaded,
    isSignedIn,
    token,
  ]);

  const handleCodeClaim = async () => {
    if (!code.trim()) {
      Alert.alert("Missing code", "Enter the gift card code.");
      return;
    }
    setIsClaiming(true);
    setError(null);
    try {
      await claimByCode({
        code: code.trim(),
        pin: pin.trim() || undefined,
      });
      setClaimed(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not claim this gift card.",
      );
    } finally {
      setIsClaiming(false);
    }
  };

  if (claimed) {
    return (
      <Screen>
        <Card className="border border-border">
          <CardContent className="items-center gap-4 p-8">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
              <CheckCircle2 size={28} color="#059669" />
            </View>
            <Text className="text-2xl font-bold text-center">
              Gift Card Claimed
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              It is now in your account and ready at checkout. Any remaining
              balance stays on the card.
            </Text>
            <View className="w-full gap-2.5 pt-2">
              <Button onPress={() => router.replace("/profile/gift-cards" as any)}>
                <Text className="font-bold text-primary-foreground">
                  View My Gift Cards
                </Text>
              </Button>
              <Button variant="outline" onPress={() => router.replace("/book")}>
                <Text className="font-semibold">Book a Detail</Text>
              </Button>
            </View>
          </CardContent>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        eyebrow="You've Got a Gift"
        title={
          context?.purchaserName
            ? `${context.purchaserName} sent you a gift card`
            : "Claim Your Gift Card"
        }
        description={
          context
            ? `$${context.amount.toFixed(0)} for River City Mobile Detailing.`
            : "Sign in or enter your gift card code and optional PIN."
        }
      />

      <GiftCardVisual
        amount={context?.amount ?? 100}
        recipientName={context?.recipientName}
        purchaserName={context?.purchaserName}
        message={context?.message}
        interactive={false}
      />

      {error ? (
        <View className="rounded-xl border border-destructive/30 bg-destructive/10 p-3">
          <Text className="text-xs font-medium text-destructive">{error}</Text>
        </View>
      ) : null}

      {isSignedIn ? (
        <Card className="border border-border">
          <CardContent className="gap-3 p-4">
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
              onPress={handleCodeClaim}
              disabled={isClaiming}
              className="flex-row items-center justify-center gap-2"
            >
              <LockKeyhole size={15} color="#ffffff" />
              <Text className="font-bold text-primary-foreground">
                {isClaiming ? "Claiming..." : "Claim Gift Card"}
              </Text>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Button onPress={() => router.push("/(auth)/sign-in")}>
          <Text className="font-bold text-primary-foreground">
            Sign in to Claim
          </Text>
        </Button>
      )}
    </Screen>
  );
}
