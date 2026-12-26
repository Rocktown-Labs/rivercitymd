import * as React from "react";
import { Platform, Pressable, Switch, TextInput, View, type KeyboardTypeOptions } from "react-native";
import { DatePicker, Host } from "@expo/ui/swift-ui";
import { Check } from "lucide-react-native";

import { useColors } from "@/components/admin/list";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

/**
 * Settings-style form rows. They sit inside a <Section>, one per line, with the
 * label on the left and the value on the right — the way iOS Settings and
 * Contacts edit things, instead of stacked boxed inputs.
 */

function Line({ first, children, className }: React.PropsWithChildren<{ first?: boolean; className?: string }>) {
  return (
    <View className="px-4">
      <View className={cn("min-h-[48px] flex-row items-center gap-3 py-2", !first && "border-t border-border/70", className)}>
        {children}
      </View>
    </View>
  );
}

export function FieldRow({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  prefix,
  suffix,
  first,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  prefix?: string;
  suffix?: string;
  first?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
}) {
  const colors = useColors();
  return (
    <Line first={first}>
      <Text className="text-[16px] text-foreground">{label}</Text>
      <View className="flex-1 flex-row items-center justify-end gap-1">
        {prefix ? <Text className="text-[16px] text-muted-foreground">{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          className="min-w-[60px] flex-shrink text-right text-[16px] text-foreground"
          style={{ color: colors.foreground, paddingVertical: 4 }}
        />
        {suffix ? <Text className="text-[16px] text-muted-foreground">{suffix}</Text> : null}
      </View>
    </Line>
  );
}

/** A full-width text field with no label, for names and descriptions. */
export function TextRow({
  value,
  onChangeText,
  placeholder,
  multiline,
  first,
  accessibilityLabel,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  first?: boolean;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  return (
    <Line first={first} className={multiline ? "items-start" : undefined}>
      <TextInput
        accessibilityLabel={accessibilityLabel ?? placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        multiline={multiline}
        className="flex-1 text-[16px] text-foreground"
        style={{ color: colors.foreground, minHeight: multiline ? 84 : undefined, paddingVertical: 4, textAlignVertical: "top" }}
      />
    </Line>
  );
}

export function ToggleRow({
  label,
  detail,
  value,
  onValueChange,
  first,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  first?: boolean;
}) {
  const colors = useColors();
  return (
    <Line first={first}>
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] text-foreground">{label}</Text>
        {detail ? <Text className="text-[13px] leading-[17px] text-muted-foreground">{detail}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: colors.accent }} accessibilityLabel={label} />
    </Line>
  );
}

/** A row you tick, for picking several things from a list. */
export function CheckRow({
  label,
  detail,
  checked,
  onToggle,
  first,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onToggle: () => void;
  first?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onToggle}
      className="active:bg-secondary"
    >
      <Line first={first}>
        <View className="flex-1 gap-0.5">
          <Text className="text-[16px] text-foreground">{label}</Text>
          {detail ? <Text className="text-[13px] text-muted-foreground">{detail}</Text> : null}
        </View>
        <View className="h-6 w-6 items-center justify-center">
          {checked ? <Check size={20} color={colors.accent} strokeWidth={2.5} /> : null}
        </View>
      </Line>
    </Pressable>
  );
}

/** One choice out of a few, shown as a row of pills inside the group. */
export function ChoiceRow<T extends string>({
  label,
  options,
  value,
  onChange,
  first,
}: {
  label: string;
  options: ReadonlyArray<{ key: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  first?: boolean;
}) {
  return (
    <Line first={first} className="flex-col items-stretch gap-2 py-3">
      <Text className="text-[13px] font-medium text-muted-foreground">{label}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Pressable
              key={o.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.key)}
              className={cn("rounded-full px-3.5 py-2", on ? "bg-accent" : "bg-secondary")}
            >
              <Text className={cn("text-[14px] font-medium", on ? "text-white" : "text-foreground")}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Line>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" or "YYYY-MM-DD" <-> Date, in local time. */
function toDate(value: string, mode: "time" | "date") {
  const d = new Date();
  if (mode === "time") {
    const [h, m] = (value || "09:00").split(":").map(Number);
    d.setHours(h || 0, m || 0, 0, 0);
  } else if (value) {
    const [y, mo, day] = value.split("-").map(Number);
    d.setFullYear(y, (mo || 1) - 1, day || 1);
  }
  return d;
}
function fromDate(d: Date, mode: "time" | "date") {
  return mode === "time"
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A row with the native iOS date or time picker on the right. */
export function DateTimeRow({
  label,
  value,
  onChange,
  mode,
  minimumDate,
  first,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  mode: "time" | "date";
  minimumDate?: Date;
  first?: boolean;
}) {
  const colors = useColors();
  return (
    <Line first={first}>
      <Text className="flex-1 text-[16px] text-foreground">{label}</Text>
      {Platform.OS === "ios" ? (
        <Host matchContents>
          <DatePicker
            selection={toDate(value, mode)}
            displayedComponents={[mode === "time" ? "hourAndMinute" : "date"]}
            range={minimumDate ? { start: minimumDate } : undefined}
            onDateChange={(d) => onChange(fromDate(d, mode))}
          />
        </Host>
      ) : (
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          placeholder={mode === "time" ? "09:00" : "2026-12-25"}
          placeholderTextColor={colors.mutedForeground}
          className="text-right text-[16px]"
          style={{ color: colors.foreground }}
        />
      )}
    </Line>
  );
}
