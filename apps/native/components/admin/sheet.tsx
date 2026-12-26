import * as React from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, View } from "react-native";

import { useColors } from "@/components/admin/list";
import { Text } from "@/components/ui/text";

/**
 * A native iOS page sheet: slides up over the page, swipes down to dismiss,
 * and carries its own Cancel / title / confirm bar like Apple's edit sheets.
 */
export function Sheet({
  visible,
  title,
  onClose,
  confirmLabel,
  onConfirm,
  confirmDisabled,
  busy,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  busy?: boolean;
}>) {
  const colors = useColors();
  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
    >
      <View className="flex-1 bg-background">
        <View className="h-14 flex-row items-center justify-between px-4">
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} className="min-w-[64px]">
            <Text className="text-[17px]" style={{ color: colors.accent }}>
              Cancel
            </Text>
          </Pressable>
          <Text className="text-[17px] font-semibold" numberOfLines={1}>
            {title}
          </Text>
          <View className="min-w-[64px] items-end">
            {onConfirm ? (
              busy ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={onConfirm}
                  disabled={confirmDisabled}
                  hitSlop={10}
                >
                  <Text
                    className="text-[17px] font-semibold"
                    style={{ color: confirmDisabled ? colors.mutedForeground : colors.accent }}
                  >
                    {confirmLabel ?? "Save"}
                  </Text>
                </Pressable>
              )
            ) : null}
          </View>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ gap: 22, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48 }}
        >
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}
