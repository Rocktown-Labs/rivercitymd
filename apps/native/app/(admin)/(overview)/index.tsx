import * as React from "react";
import { Linking, Platform, Pressable, View, StyleSheet } from "react-native";
import { useQuery } from "convex/react";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { router } from "expo-router";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { AppointmentRow, STATUS_META } from "@/components/admin/appointment-row";
import { Icon, IconTile, Row, Section, useColors } from "@/components/admin/list";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { appointmentHref } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDay, formatMoney, formatTime, isPastDay, vehicleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function greeting(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "in 45 min", "in 3 hrs", "Tomorrow", "in 4 days" */
function countdown(apt: { scheduledDate: string; scheduledTime: string }, now: Date) {
  const [y, m, d] = apt.scheduledDate.split("-").map(Number);
  const [hh, mm] = apt.scheduledTime.split(":").map(Number);
  const start = new Date(y, m - 1, d, hh, mm);
  const minutes = Math.round((start.getTime() - now.getTime()) / 60000);
  if (minutes <= 0) return "Now";
  if (apt.scheduledDate === dateKey(now)) {
    return minutes < 60 ? `in ${minutes} min` : `in ${Math.round(minutes / 60)} hr${minutes >= 90 ? "s" : ""}`;
  }
  const days = Math.round(
    (new Date(y, m - 1, d).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000,
  );
  return days === 1 ? "Tomorrow" : `in ${days} days`;
}

function NextUpCard({ apt, sameDay, now }: { apt: any; sameDay: any[]; now: Date }) {
  const service = apt.services?.find(Boolean)?.name;
  const vehicle = vehicleLabel(apt.vehicles?.find(Boolean));
  const address = [apt.location?.street, apt.location?.city].filter(Boolean).join(", ");
  const status = STATUS_META[apt.status];
  const open = () => router.push(appointmentHref("(overview)", apt._id) as any);
  const directions = () => {
    const q = encodeURIComponent([address, apt.location?.state].filter(Boolean).join(", "));
    void Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${q}` : `geo:0,0?q=${q}`);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Next up: ${apt.user?.name}, ${formatDay(apt.scheduledDate)} at ${formatTime(apt.scheduledTime)}`}
      onPress={open}
      unstable_pressDelay={0}
      className="overflow-hidden rounded-[26px] active:opacity-90"
      style={{ backgroundColor: "#1f1b17" }}
    >
      {/* soft teal glow in the corner */}
      <Svg pointerEvents="none" width={300} height={300} style={{ position: "absolute", right: -120, top: -140 }}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#2a8fa8" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#2a8fa8" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={150} cy={150} r={150} fill="url(#glow)" />
      </Svg>
      <View className="gap-4 p-5">
        <View className="flex-row items-center justify-between">
          <Text className="text-[12px] font-semibold uppercase tracking-[1.4px] text-white/60">Next up</Text>
          <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: "rgba(255,255,255,0.12)" }}>
            <Text className="text-[12px] font-semibold text-white">{countdown(apt, now)}</Text>
          </View>
        </View>

        <View className="gap-1">
          <Text className="text-[34px] font-bold tracking-[-1px] text-white">
            {formatTime(apt.scheduledTime)}
            <Text className="text-[17px] font-semibold text-white/60">
              {"  "}
              {formatDay(apt.scheduledDate)}
            </Text>
          </Text>
          <Text className="text-[20px] font-semibold text-white" numberOfLines={1}>
            {apt.user?.name ?? "Customer"}
          </Text>
          <Text className="text-[14px] text-white/70" numberOfLines={1}>
            {[service, vehicle].filter(Boolean).join(" · ")}
          </Text>
          {address ? (
            <Text className="text-[14px] text-white/50" numberOfLines={1}>
              {address}
            </Text>
          ) : null}
        </View>

        {sameDay.length ? (
          <View className="gap-0.5 rounded-2xl" style={{ backgroundColor: "rgba(255,255,255,0.07)" }}>
            <Text className="px-3.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[1.2px] text-white/50">
              Then, same day · {sameDay.length} more
            </Text>
            {sameDay.slice(0, 3).map((a: any, i: number) => (
              <Pressable
                key={a._id}
                accessibilityRole="button"
                accessibilityLabel={`${formatTime(a.scheduledTime)}, ${a.user?.name ?? "Customer"}`}
                onPress={() => router.push(appointmentHref("(overview)", a._id) as any)}
                className="flex-row items-center gap-3 px-3.5 py-2.5 active:opacity-60"
                style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.12)" } : undefined}
              >
                <Text className="w-[68px] text-[14px] font-semibold text-white">{formatTime(a.scheduledTime)}</Text>
                <View className="flex-1">
                  <Text className="text-[14px] font-medium text-white" numberOfLines={1}>
                    {a.user?.name ?? "Customer"}
                  </Text>
                  <Text className="text-[12px] text-white/55" numberOfLines={1}>
                    {[a.services?.find(Boolean)?.name, vehicleLabel(a.vehicles?.find(Boolean))].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[a.status]?.color ?? "#fff" }} />
              </Pressable>
            ))}
            {sameDay.length > 3 ? (
              <Text className="px-3.5 pb-3 text-[13px] font-medium text-white/60">+{sameDay.length - 3} more that day</Text>
            ) : (
              <View className="h-1.5" />
            )}
          </View>
        ) : null}

        <View className="flex-row items-center gap-2.5">
          <Pressable
            accessibilityRole="button"
            onPress={directions}
            className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-white active:opacity-80"
          >
            <Icon sf="car.fill" size={16} color="#1f1b17" />
            <Text className="text-[15px] font-semibold" style={{ color: "#1f1b17" }}>
              Directions
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={open}
            className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-2xl active:opacity-80"
            style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
          >
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: status?.color ?? "#fff" }} />
            <Text className="text-[15px] font-semibold text-white">{status?.label ?? "Open"}</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function WeekStrip({ counts, now }: { counts: Map<string, number>; now: Date }) {
  const colors = useColors();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return { key: dateKey(d), letter: d.toLocaleDateString("en-US", { weekday: "narrow" }), num: d.getDate() };
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="This week's schedule"
      onPress={() => router.navigate("/(admin)/(appointments)/appointments" as any)}
      className="flex-row px-2 py-3 active:bg-secondary"
    >
      {days.map((d, i) => {
        const n = counts.get(d.key) ?? 0;
        const today = i === 0;
        return (
          <View key={d.key} className="flex-1 items-center gap-1.5">
            <Text className="text-[11px] font-semibold text-muted-foreground">{d.letter}</Text>
            <View
              className="h-9 w-9 items-center justify-center rounded-full"
              style={today ? { backgroundColor: colors.accent } : undefined}
            >
              <Text className={cn("text-[16px] font-semibold", today ? "text-white" : "text-foreground")}>{d.num}</Text>
            </View>
            <View className="h-1.5 flex-row gap-[3px]">
              {Array.from({ length: Math.min(n, 3) }).map((_, k) => (
                <View key={k} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: colors.accent }} />
              ))}
            </View>
          </View>
        );
      })}
    </Pressable>
  );
}

const LAST_MONTH = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toLocaleDateString("en-US", {
  month: "short",
});

export default function AdminOverviewScreen() {
  const colors = useColors();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const on = isAdmin ? {} : "skip";

  const stats = useQuery(api.analytics.getMonthlyStats, on);
  const analytics = useQuery(api.analytics.getDashboardAnalytics, isAdmin ? { months: 6 } : "skip");
  const appointments = useQuery(api.appointments.listWithDetails, on);
  const pendingTripLogs = useQuery(api.tripLogs.getPendingRequiredCount, on) ?? 0;
  const unpaidInvoices = useQuery(api.invoices.getUnpaidInvoicesCountAdmin, on) ?? 0;
  const newReviews = useQuery(api.reviews.getNewReviewsCount, on) ?? 0;

  // Re-render each minute so the countdown stays honest.
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const upcoming = React.useMemo(
    () =>
      (appointments ?? [])
        .filter((a: any) => !isPastDay(a.scheduledDate) && a.status !== "cancelled" && a.status !== "completed")
        .sort((a: any, b: any) =>
          `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`),
        ),
    [appointments],
  );
  const counts = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const a of upcoming) m.set(a.scheduledDate, (m.get(a.scheduledDate) ?? 0) + 1);
    return m;
  }, [upcoming]);
  const [next, ...rest] = upcoming;
  // Jobs on the same day as "Next up" ride along inside its card; "Later" is everything after that day.
  const sameDay = next ? rest.filter((a: any) => a.scheduledDate === next.scheduledDate) : [];
  const later = next ? rest.filter((a: any) => a.scheduledDate !== next.scheduledDate) : rest;
  const awaitingConfirmation = upcoming.filter((a: any) => a.status === "pending").length;

  const change = Number(stats?.revenueChange ?? 0);
  const changeText =
    !Number.isFinite(change) || change === 0
      ? `Same as ${LAST_MONTH}`
      : `${change > 0 ? "▲" : "▼"} ${Math.abs(change).toFixed(0)}% vs ${LAST_MONTH}`;
  const firstName = currentUser?.name?.split(" ")[0];

  const attention = [
    awaitingConfirmation > 0 && {
      title: `${awaitingConfirmation} awaiting confirmation`,
      sf: "clock.badge.exclamationmark.fill" as const,
      tint: "#d98a0b",
      onPress: () => router.navigate("/(admin)/(appointments)/appointments" as any),
    },
    unpaidInvoices > 0 && {
      title: `${unpaidInvoices} unpaid invoice${unpaidInvoices === 1 ? "" : "s"}`,
      sf: "doc.text.fill" as const,
      tint: "#34a853",
      onPress: () => router.push("/(admin)/(overview)/payments" as any),
    },
    pendingTripLogs > 0 && {
      title: `${pendingTripLogs} trip log${pendingTripLogs === 1 ? "" : "s"} to finish`,
      sf: "fuelpump.fill" as const,
      tint: "#4a5568",
      onPress: () => router.push("/(admin)/(overview)/logs" as any),
    },
    newReviews > 0 && {
      title: `${newReviews} new review${newReviews === 1 ? "" : "s"}`,
      sf: "star.fill" as const,
      tint: "#f4b400",
      onPress: () => router.push("/(admin)/(overview)/reviews" as any),
    },
  ].filter(Boolean) as Array<{ title: string; sf: any; tint: string; onPress: () => void }>;

  return (
    <Screen native>
      <View className="gap-0.5 px-1">
        <Text className="text-[15px] font-medium text-muted-foreground">
          {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </Text>
        <Text className="text-[20px] font-semibold tracking-[-0.3px]">
          {greeting(now)}
          {firstName ? `, ${firstName}` : ""}
        </Text>
      </View>

      {next ? (
        <NextUpCard apt={next} sameDay={sameDay} now={now} />
      ) : (
        <View className="items-center gap-1 rounded-[26px] bg-card px-5 py-8">
          <Icon sf="calendar.badge.checkmark" size={28} color={colors.accent} />
          <Text className="mt-2 text-[17px] font-semibold">Nothing on the books</Text>
          <Text className="text-center text-[14px] text-muted-foreground">
            New bookings show up here the moment they come in.
          </Text>
        </View>
      )}

      <Section title="This week">
        <WeekStrip counts={counts} now={now} />
      </Section>

      <Section title={now.toLocaleDateString("en-US", { month: "long" })}>
        <View className="gap-4 px-4 pb-4 pt-4">
          <View className="flex-row items-end justify-between">
            <View className="gap-0.5">
              <Text className="text-[13px] font-medium text-muted-foreground">Revenue</Text>
              <Text className="text-[34px] font-bold tracking-[-1px]">{formatMoney(stats?.totalRevenue)}</Text>
            </View>
            <Text
              className={cn(
                "pb-2 text-[13px] font-semibold",
                change > 0 ? "text-emerald-600" : change < 0 ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {changeText}
            </Text>
          </View>
          {analytics?.monthlyData?.length ? (
            <RevenueChart data={analytics.monthlyData} color={colors.accent} />
          ) : null}
        </View>
        <View className="flex-row border-t border-border/70">
          {[
            { label: "Bookings", value: String(stats?.bookingsCount ?? 0) },
            { label: "Customers", value: String(stats?.activeCustomers ?? 0) },
            { label: "Deposits", value: formatMoney(stats?.totalDeposits) },
          ].map((s, i) => (
            <View key={s.label} className={cn("flex-1 gap-0.5 px-4 py-3", i > 0 && "border-l border-border/70")}>
              <Text className="text-[12px] text-muted-foreground">{s.label}</Text>
              <Text className="text-[17px] font-semibold">{s.value}</Text>
            </View>
          ))}
        </View>
      </Section>

      {attention.length ? (
        <Section title="Needs attention">
          {attention.map((item, i) => (
            <Row
              key={item.title}
              first={i === 0}
              title={item.title}
              leading={<IconTile sf={item.sf} tint={item.tint} />}
              onPress={item.onPress}
            />
          ))}
        </Section>
      ) : null}

      {later.length ? (
        <Section
          title="Coming up"
          action={
            later.length > 4 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate("/(admin)/(appointments)/appointments" as any)}
                hitSlop={8}
              >
                <Text className="text-[15px] font-medium" style={{ color: colors.accent }}>
                  See all
                </Text>
              </Pressable>
            ) : undefined
          }
        >
          {later.slice(0, 4).map((apt: any, i: number) => (
            <View key={apt._id}>
              {i === 0 || later[i - 1].scheduledDate !== apt.scheduledDate ? (
                <Text
                  className={cn(
                    "px-4 pb-1 text-[12px] font-semibold text-muted-foreground",
                    i === 0 ? "pt-3" : "border-t border-border/70 pt-3",
                  )}
                >
                  {formatDay(apt.scheduledDate)}
                </Text>
              ) : null}
              <AppointmentRow
                first
                appointment={apt}
                onPress={() => router.push(appointmentHref("(overview)", apt._id) as any)}
              />
            </View>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}
