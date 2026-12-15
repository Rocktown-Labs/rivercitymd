import * as React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { BrandMark } from "@/components/brand-mark";
import { Text } from "@/components/ui/text";

export type NativeGiftCardVisualProps = {
  amount: number;
  balance?: number;
  code?: string | null;
  codeLast4?: string;
  recipientName?: string;
  purchaserName?: string;
  message?: string;
  status?: string;
  interactive?: boolean;
  compact?: boolean;
};

export function GiftCardVisual({
  amount,
  balance,
  code,
  codeLast4,
  recipientName,
  purchaserName,
  message,
  status,
  interactive = true,
  compact = false,
}: NativeGiftCardVisualProps) {
  const [flipped, setFlipped] = React.useState(false);
  const progress = useSharedValue(0);

  const displayCode =
    code || (codeLast4 ? `•••• •••• •••• ${codeLast4}` : "Available after purchase");
  const displayBalance = balance ?? amount;

  const handleToggle = () => {
    if (!interactive) return;
    if (Platform.OS !== "web") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const next = !flipped;
    setFlipped(next);
    progress.value = withSpring(next ? 1 : 0, {
      damping: 18,
      stiffness: 170,
    });
  };

  const frontStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(progress.value, [0, 1], [0, 180]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      opacity: progress.value < 0.5 ? 1 : 0,
    };
  });

  const backStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(progress.value, [0, 1], [180, 360]);
    return {
      transform: [{ perspective: 1200 }, { rotateY: `${rotateY}deg` }],
      opacity: progress.value >= 0.5 ? 1 : 0,
    };
  });

  const height = compact ? 186 : 216;

  return (
    <View className="w-full">
      <Pressable
        accessibilityRole={interactive ? "button" : undefined}
        accessibilityLabel={
          interactive
            ? flipped
              ? "Gift card back. Tap to see front."
              : "Gift card front. Tap to reveal balance and code."
            : "River City Mobile Detailing Gift Card"
        }
        onPress={handleToggle}
        disabled={!interactive}
        style={[styles.container, { height }]}
      >
        {/* Front Face */}
        <Animated.View
          style={[
            styles.face,
            styles.frontFace,
            { height },
            frontStyle,
          ]}
        >
          <View className="flex-row items-start justify-between">
            <BrandMark />
            <View className="items-end">
              <Text className="text-[10px] font-bold uppercase tracking-[2px] text-white/55">
                River City
              </Text>
              <Text className="text-[9px] uppercase tracking-[1.5px] text-white/35">
                Mobile Detailing
              </Text>
            </View>
          </View>

          <View>
            <Text className="text-[10px] font-bold uppercase tracking-[3px] text-[#c9a227]">
              Gift Card
            </Text>
            <Text
              className={`font-bold tracking-tight text-white ${
                compact ? "mt-0.5 text-3xl" : "mt-1 text-4xl"
              }`}
            >
              ${amount.toFixed(0)}
            </Text>
          </View>

          <View className="flex-row items-end justify-between">
            <Text className="text-[9px] uppercase tracking-[1.6px] text-white/45">
              {status === "pending_payment"
                ? "Awaiting payment"
                : status === "voided"
                  ? "Voided"
                  : status === "depleted"
                    ? "Balance used"
                    : "Valid indefinitely"}
            </Text>
            <Text className="text-[9px] font-semibold uppercase tracking-[1.6px] text-[#c9a227]">
              Little Rock, AR
            </Text>
          </View>
        </Animated.View>

        {/* Back Face */}
        <Animated.View
          style={[
            styles.face,
            styles.backFace,
            { height },
            backStyle,
          ]}
        >
          <View className="flex-row items-center justify-between border-b border-black/15 pb-1.5">
            <Text className="text-[10px] font-bold uppercase tracking-[2.4px] text-[#8a6a12]">
              Gift Card
            </Text>
            <Text className="text-[10px] font-semibold text-[#1a1714]/60">
              Available: ${displayBalance.toFixed(2)}
            </Text>
          </View>

          <View className="flex-row gap-3">
            <View className="flex-1">
              <Text className="text-[9px] font-semibold uppercase tracking-wider text-[#1a1714]/45">
                To
              </Text>
              <Text numberOfLines={1} className="text-xs font-semibold text-[#1a1714]">
                {recipientName || "—"}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[9px] font-semibold uppercase tracking-wider text-[#1a1714]/45">
                From
              </Text>
              <Text numberOfLines={1} className="text-xs font-semibold text-[#1a1714]">
                {purchaserName || "—"}
              </Text>
            </View>
          </View>

          <View className="rounded-lg border border-dashed border-black/25 bg-white/60 px-3 py-2">
            <Text className="text-[8px] font-semibold uppercase tracking-[1.8px] text-[#1a1714]/45">
              Code
            </Text>
            <Text
              numberOfLines={1}
              className="mt-0.5 font-mono text-xs font-bold tracking-wider text-[#1a1714]"
            >
              {displayCode}
            </Text>
          </View>

          <Text
            numberOfLines={1}
            className="text-[10px] italic text-[#1a1714]/60"
          >
            {message ? `"${message}"` : "Redeem at rivercitymd.com/gift-cards"}
          </Text>
        </Animated.View>
      </Pressable>

      {interactive ? (
        <Text className="mt-2 text-center text-[10px] font-semibold uppercase tracking-[1.8px] text-muted-foreground">
          {flipped ? "Tap to flip back" : "Tap card to reveal details"}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    position: "relative",
  },
  face: {
    position: "absolute",
    inset: 0,
    borderRadius: 20,
    padding: 18,
    justifyContent: "space-between",
    backfaceVisibility: "hidden",
  },
  frontFace: {
    backgroundColor: "#141210",
    borderWidth: 1.5,
    borderColor: "rgba(201, 162, 39, 0.45)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 8,
  },
  backFace: {
    backgroundColor: "#f4efe6",
    borderWidth: 1,
    borderColor: "rgba(26, 23, 20, 0.14)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
});
