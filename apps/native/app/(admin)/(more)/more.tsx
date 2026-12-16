import * as React from "react";
import { Alert } from "react-native";
import { useClerk } from "@clerk/expo";
import { useQuery } from "convex/react";
import { router } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { api } from "@rivercitymd/backend/convex/_generated/api";

import { IconTile, Row, Section } from "@/components/admin/list";
import { Screen } from "@/components/screen";
import { useAppView } from "@/lib/app-view";

export default function AdminMoreScreen() {
  const { signOut } = useClerk();
  const { setViewMode } = useAppView();
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";

  const unpaidInvoicesCount = useQuery(api.invoices.getUnpaidInvoicesCountAdmin, isAdmin ? {} : "skip") ?? 0;
  const newReviewsCount = useQuery(api.reviews.getNewReviewsCount, isAdmin ? {} : "skip") ?? 0;
  const pendingTripLogsCount = useQuery(api.tripLogs.getPendingRequiredCount, isAdmin ? {} : "skip") ?? 0;
  const outOfAreaRequestCount = useQuery(api.bookingDrafts.getOutOfAreaRequestCount, isAdmin ? {} : "skip") ?? 0;

  const open = (path: string) => router.push(`/(admin)/(more)/${path}` as any);
  const groups: Array<{
    title: string;
    rows: Array<{ title: string; path: string; sf: SFSymbol; tint: string; badge?: number }>;
  }> = [
    {
      title: "Money",
      rows: [
        { title: "Analytics", path: "analytics", sf: "chart.xyaxis.line", tint: "#2a8fa8" },
        { title: "Payments & Invoices", path: "payments", sf: "creditcard.fill", tint: "#34a853", badge: unpaidInvoicesCount },
        { title: "Gift Cards", path: "gift-cards", sf: "giftcard.fill", tint: "#c9a227" },
        { title: "Coupons", path: "coupons", sf: "tag.fill", tint: "#e8710a" },
      ],
    },
    {
      title: "Customers",
      rows: [
        { title: "Reviews", path: "reviews", sf: "star.fill", tint: "#f4b400", badge: newReviewsCount },
        { title: "Maintenance Club", path: "subscriptions", sf: "arrow.triangle.2.circlepath", tint: "#5b6ee1" },
        { title: "Campaigns & Recovery", path: "campaigns", sf: "envelope.fill", tint: "#d14a8b" },
        { title: "Out-of-Area Requests", path: "out-of-area", sf: "map.fill", tint: "#7a6a58", badge: outOfAreaRequestCount },
      ],
    },
    {
      title: "Operations",
      rows: [
        { title: "Trip Logs & Mileage", path: "logs", sf: "fuelpump.fill", tint: "#4a5568", badge: pendingTripLogsCount },
        { title: "Business Settings", path: "settings", sf: "gearshape.fill", tint: "#8e8e93" },
      ],
    },
  ];

  return (
    <Screen native>
      {groups.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.rows.map((row, i) => (
            <Row
              key={row.path}
              first={i === 0}
              title={row.title}
              badge={row.badge}
              leading={<IconTile sf={row.sf} tint={row.tint} />}
              onPress={() => open(row.path)}
            />
          ))}
        </Section>
      ))}

      <Section title="Account">
        {isAdmin ? (
          <Row
            first
            title="Switch to Customer View"
            leading={<IconTile sf="person.crop.circle" tint="#2a8fa8" />}
            onPress={() => {
              setViewMode("customer");
              router.replace("/(tabs)");
            }}
          />
        ) : null}
        <Row
          first={!isAdmin}
          title="Sign Out"
          destructive
          chevron={false}
          onPress={() =>
            Alert.alert("Sign out?", undefined, [
              { text: "Cancel", style: "cancel" },
              { text: "Sign Out", style: "destructive", onPress: () => void signOut() },
            ])
          }
        />
      </Section>
    </Screen>
  );
}
