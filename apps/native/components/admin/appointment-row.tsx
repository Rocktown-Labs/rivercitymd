import * as React from "react";
import { Pressable, View } from "react-native";
import { ChevronRight } from "lucide-react-native";

import { useColors } from "@/components/admin/list";
import { Text } from "@/components/ui/text";
import { formatMoney, formatTime, vehicleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export const STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: "Pending", color: "#d98a0b" },
  confirmed: { label: "Confirmed", color: "#2a8fa8" },
  in_progress: { label: "In progress", color: "#3b6fd8" },
  completed: { label: "Completed", color: "#2f9e5b" },
  cancelled: { label: "Cancelled", color: "#b4342c" },
  rescheduled: { label: "Rescheduled", color: "#8e8e93" },
};

export function StatusLabel({ status, size = "sm" }: { status: string; size?: "sm" | "md" }) {
  const meta = STATUS_META[status] ?? { label: status, color: "#8e8e93" };
  return (
    <View className="flex-row items-center gap-1.5">
      <View
        className={size === "md" ? "h-2.5 w-2.5 rounded-full" : "h-2 w-2 rounded-full"}
        style={{ backgroundColor: meta.color }}
      />
      <Text
        className={cn("font-semibold", size === "md" ? "text-[14px]" : "text-[12px]")}
        style={{ color: meta.color }}
      >
        {meta.label}
      </Text>
    </View>
  );
}

type AppointmentLike = {
  _id: string;
  status: string;
  scheduledTime?: string;
  totalPrice?: number;
  user?: { name?: string } | null;
  userName?: string;
  services?: Array<{ name?: string } | null>;
  vehicles?: Array<{ year?: number; make?: string; model?: string } | null>;
  location?: { city?: string };
};

/** One appointment in a list: time on the left, who and what in the middle, status and price on the right. */
export function AppointmentRow({
  appointment,
  onPress,
  first,
}: {
  appointment: AppointmentLike;
  onPress: () => void;
  first?: boolean;
}) {
  const colors = useColors();
  const [time, meridiem] = formatTime(appointment.scheduledTime).split(" ");
  const service = appointment.services?.find(Boolean)?.name;
  const extraServices = Math.max(0, (appointment.services?.filter(Boolean).length ?? 0) - 1);
  const vehicle = vehicleLabel(appointment.vehicles?.find(Boolean));
  const detail = [
    service ? `${service}${extraServices ? ` +${extraServices}` : ""}` : null,
    vehicle || appointment.location?.city,
  ]
    .filter(Boolean)
    .join(" · ");
  const muted = appointment.status === "cancelled";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${appointment.user?.name ?? appointment.userName ?? "Customer"}, ${formatTime(
        appointment.scheduledTime,
      )}, ${STATUS_META[appointment.status]?.label ?? appointment.status}`}
      onPress={onPress}
      unstable_pressDelay={0}
      className="active:bg-secondary"
    >
      <View className="flex-row items-center gap-3 pl-4">
        <View className="w-[52px] items-start">
          <Text className={cn("text-[17px] font-semibold tracking-[-0.3px]", muted && "text-muted-foreground")}>
            {time || "—"}
          </Text>
          <Text className="text-[11px] font-medium text-muted-foreground">{meridiem}</Text>
        </View>
        <View
          className={cn(
            "flex-1 flex-row items-center gap-2 py-3 pr-3",
            !first && "border-t border-border/70",
          )}
        >
          <View className="flex-1 gap-1">
            <Text
              className={cn("text-[16px] font-semibold", muted && "text-muted-foreground line-through")}
              numberOfLines={1}
            >
              {appointment.user?.name ?? appointment.userName ?? "Customer"}
            </Text>
            {detail ? (
              <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
                {detail}
              </Text>
            ) : null}
            <StatusLabel status={appointment.status} />
          </View>
          <Text className="text-[15px] font-semibold text-foreground">
            {formatMoney(appointment.totalPrice)}
          </Text>
          <ChevronRight size={17} color={colors.mutedForeground} />
        </View>
      </View>
    </Pressable>
  );
}
