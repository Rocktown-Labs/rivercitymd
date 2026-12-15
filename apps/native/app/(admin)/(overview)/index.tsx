import * as React from "react";
import { View } from "react-native";
import { useQuery } from "convex/react";
import { router } from "expo-router";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { AppointmentRow } from "@/components/admin/appointment-row";
import { IconTile, Row, Section, Stat } from "@/components/admin/list";
import { appointmentHref } from "@/components/admin/stack";
import { Screen } from "@/components/screen";
import { Text } from "@/components/ui/text";
import { formatDay, formatMoney, isPastDay } from "@/lib/format";

const LAST_MONTH = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toLocaleDateString("en-US", {
  month: "short",
});

function change(value?: string) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n === 0) return { text: `Same as ${LAST_MONTH}`, positive: undefined };
  return { text: `${n > 0 ? "▲" : "▼"} ${Math.abs(n).toFixed(0)}% vs ${LAST_MONTH}`, positive: n > 0 };
}

export default function AdminOverviewScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";
  const on = isAdmin ? {} : "skip";

  const stats = useQuery(api.analytics.getMonthlyStats, on);
  const appointments = useQuery(api.appointments.listWithDetails, on);
  const pendingTripLogs = useQuery(api.tripLogs.getPendingRequiredCount, on) ?? 0;
  const unpaidInvoices = useQuery(api.invoices.getUnpaidInvoicesCountAdmin, on) ?? 0;
  const newReviews = useQuery(api.reviews.getNewReviewsCount, on) ?? 0;

  const upcoming = React.useMemo(
    () =>
      (appointments ?? [])
        .filter(
          (a: any) =>
            !isPastDay(a.scheduledDate) && a.status !== "cancelled" && a.status !== "completed",
        )
        .sort((a: any, b: any) =>
          `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`),
        ),
    [appointments],
  );
  const awaitingConfirmation = upcoming.filter((a: any) => a.status === "pending").length;

  // Group the next few jobs by day so the list reads like a schedule.
  const nextDays = React.useMemo(() => {
    const days: Array<{ day: string; items: any[] }> = [];
    for (const apt of upcoming.slice(0, 6)) {
      const last = days[days.length - 1];
      if (last?.day === apt.scheduledDate) last.items.push(apt);
      else days.push({ day: apt.scheduledDate, items: [apt] });
    }
    return days;
  }, [upcoming]);

  const revenueChange = change(stats?.revenueChange);
  const bookingChange = change(stats?.bookingsChange);
  const month = new Date().toLocaleDateString("en-US", { month: "long" });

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
      <View className="gap-2">
        <Text className="px-1 text-[13px] font-semibold uppercase tracking-[0.6px] text-muted-foreground">
          {month}
        </Text>
        <View className="flex-row gap-2.5">
          <Stat
            label="Revenue"
            value={formatMoney(stats?.totalRevenue)}
            detail={revenueChange.text}
            positive={revenueChange.positive}
          />
          <Stat
            label="Bookings"
            value={String(stats?.bookingsCount ?? 0)}
            detail={bookingChange.text}
            positive={bookingChange.positive}
          />
          <Stat label="Customers" value={String(stats?.activeCustomers ?? 0)} detail="Active" />
        </View>
        {stats?.totalDeposits ? (
          <Text className="px-1 text-[13px] text-muted-foreground">
            {formatMoney(stats.totalDeposits)} collected in deposits this month.
          </Text>
        ) : null}
      </View>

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

      {nextDays.length ? (
        nextDays.map((group, gi) => (
          <Section
            key={group.day}
            title={gi === 0 ? `Up next · ${formatDay(group.day)}` : formatDay(group.day)}
          >
            {group.items.map((apt, i) => (
              <AppointmentRow
                key={apt._id}
                first={i === 0}
                appointment={apt}
                onPress={() => router.push(appointmentHref("(overview)", apt._id) as any)}
              />
            ))}
          </Section>
        ))
      ) : (
        <Section title="Up next">
          <Row first title="Nothing on the books yet" subtitle="New bookings show up here as they come in." />
        </Section>
      )}

      {upcoming.length > 6 ? (
        <Section>
          <Row
            first
            title={`All ${upcoming.length} upcoming appointments`}
            onPress={() => router.navigate("/(admin)/(appointments)/appointments" as any)}
          />
        </Section>
      ) : null}
    </Screen>
  );
}
