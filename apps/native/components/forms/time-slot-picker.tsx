import * as React from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useQuery } from "convex/react";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

import type { Id } from "@rivercitymd/backend/convex/_generated/dataModel";

export interface TimeSlotPickerProps {
  selectedDate: string; // YYYY-MM-DD
  onDateChange?: (date: string) => void;
  onSelectDate?: (date: string) => void;
  selectedTime: string; // HH:MM
  onTimeChange?: (time: string) => void;
  onSelectTime?: (time: string) => void;
  duration?: number;
  durationMinutes?: number;
  ignoreAppointmentId?: Id<"appointments">;
}

function getNextDays(count = 14) {
  const days: Array<{ date: string; dayOfWeek: string; dayNum: string; month: string }> = [];
  const now = new Date();

  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const dateStr = `${year}-${month}-${day}`;

    days.push({
      date: dateStr,
      dayOfWeek: d.toLocaleDateString("en-US", { weekday: "short" }),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString("en-US", { month: "short" }),
    });
  }
  return days;
}

function formatTime12h(timeStr: string) {
  if (!timeStr) return "";
  const [hoursStr, minutesStr] = timeStr.split(":");
  const hours = parseInt(hoursStr, 10);
  const ampm = hours >= 12 ? "PM" : "AM";
  const formattedHours = hours % 12 || 12;
  return `${formattedHours}:${minutesStr} ${ampm}`;
}

export function TimeSlotPicker({
  selectedDate,
  onDateChange,
  onSelectDate,
  selectedTime,
  onTimeChange,
  onSelectTime,
  duration,
  durationMinutes = 60,
  ignoreAppointmentId,
}: TimeSlotPickerProps) {
  const handleDateChange = onDateChange || onSelectDate || (() => {});
  const handleTimeChange = onTimeChange || onSelectTime || (() => {});
  const resolvedDuration = duration ?? durationMinutes;

  const days = React.useMemo(() => getNextDays(14), []);

  // Initialize selectedDate if empty
  React.useEffect(() => {
    if (!selectedDate && days.length > 0) {
      handleDateChange(days[0].date);
    }
  }, [selectedDate, days, handleDateChange]);

  const slotsQuery = useQuery(
    api.availability.getAvailableTimeSlots,
    selectedDate
      ? {
          date: selectedDate,
          serviceDuration: resolvedDuration,
          ignoreAppointmentId,
        }
      : "skip",
  );

  const isLoading = selectedDate ? slotsQuery === undefined : false;
  const rawSlots = slotsQuery || [];

  // Filter strictly for available slots and exclude past time slots for today
  const availableSlots = React.useMemo(() => {
    const now = new Date();
    const todayYear = now.getFullYear();
    const todayMonth = String(now.getMonth() + 1).padStart(2, "0");
    const todayDay = String(now.getDate()).padStart(2, "0");
    const todayKey = `${todayYear}-${todayMonth}-${todayDay}`;
    const isToday = selectedDate === todayKey;

    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

    return rawSlots.filter((slot) => {
      if (!slot.available) return false;
      if (isToday) {
        const [h, m] = slot.time.split(":").map(Number);
        const slotMinutes = h * 60 + m;
        // Require at least a 30-minute lead time for same-day booking
        return slotMinutes > currentTotalMinutes + 30;
      }
      return true;
    });
  }, [rawSlots, selectedDate]);

  // If selectedTime is in the past for today or not in availableSlots, clear it
  React.useEffect(() => {
    if (selectedTime && availableSlots.length > 0) {
      const isValid = availableSlots.some((s) => s.time === selectedTime);
      if (!isValid && !isLoading) {
        handleTimeChange("");
      }
    }
  }, [selectedDate, availableSlots, selectedTime, isLoading, handleTimeChange]);

  const morningSlots = React.useMemo(() => {
    return availableSlots.filter((s) => {
      const h = parseInt(s.time.split(":")[0], 10);
      return h < 12;
    });
  }, [availableSlots]);

  const afternoonSlots = React.useMemo(() => {
    return availableSlots.filter((s) => {
      const h = parseInt(s.time.split(":")[0], 10);
      return h >= 12;
    });
  }, [availableSlots]);

  const renderGroup = (label: string, slots: typeof availableSlots) =>
    slots.length ? (
      <View className="gap-2.5">
        <Text className="text-[13px] font-semibold uppercase tracking-[0.6px] text-muted-foreground">
          {label}
        </Text>
        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
          {slots.map((slot) => {
            const isSelected = selectedTime === slot.time;
            return (
              <Pressable
                key={slot.time}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                onPress={() => handleTimeChange(slot.time)}
                className="items-center justify-center rounded-xl py-3 active:opacity-70"
                style={{
                  width: "31.5%",
                  backgroundColor: isSelected ? THEME.light.accent : THEME.light.card,
                }}
              >
                <Text
                  className="text-[15px] font-semibold"
                  style={{ color: isSelected ? "#fff" : THEME.light.foreground }}
                >
                  {formatTime12h(slot.time)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    ) : null;

  return (
    <View className="gap-6">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-4"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {days.map((item, i) => {
          const isSelected = selectedDate === item.date;
          return (
            <Pressable
              key={item.date}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${item.dayOfWeek} ${item.month} ${item.dayNum}`}
              onPress={() => {
                handleDateChange(item.date);
                handleTimeChange("");
              }}
              className="w-[58px] items-center gap-1 rounded-2xl py-3 active:opacity-70"
              style={{ backgroundColor: isSelected ? THEME.light.foreground : THEME.light.card }}
            >
              <Text
                className="text-[12px] font-medium"
                style={{ color: isSelected ? "rgba(255,255,255,0.7)" : THEME.light.mutedForeground }}
              >
                {i === 0 ? "Today" : item.dayOfWeek}
              </Text>
              <Text
                className="text-[20px] font-semibold"
                style={{ color: isSelected ? "#fff" : THEME.light.foreground }}
              >
                {item.dayNum}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {resolvedDuration ? (
        <Text className="-mt-2 text-[14px] text-muted-foreground">
          {selectedDate
            ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
            : ""}
          {` · takes about ${Math.floor(resolvedDuration / 60) ? `${Math.floor(resolvedDuration / 60)}h ` : ""}${resolvedDuration % 60 ? `${resolvedDuration % 60}m` : ""}`.trimEnd()}
        </Text>
      ) : null}

      {isLoading ? (
        <View className="items-center py-8">
          <ActivityIndicator color={THEME.light.accent} />
        </View>
      ) : availableSlots.length === 0 ? (
        <View className="items-center gap-1 rounded-2xl bg-card px-6 py-8">
          <Text className="text-[16px] font-semibold text-foreground">Fully booked</Text>
          <Text className="text-center text-[14px] text-muted-foreground">Try another day.</Text>
        </View>
      ) : (
        <>
          {renderGroup("Morning", morningSlots)}
          {renderGroup("Afternoon", afternoonSlots)}
        </>
      )}
    </View>
  );
}
