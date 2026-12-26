import { Stack } from "expo-router";

import { useAdminStackOptions } from "@/components/admin/stack";

export const unstable_settings = { initialRouteName: "more" };

export default function Layout() {
  const screenOptions = useAdminStackOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="more" options={{ title: "More" }} />
      <Stack.Screen name="analytics" options={{ title: "Analytics" }} />
      <Stack.Screen name="payments" options={{ title: "Payments & Invoices" }} />
      <Stack.Screen name="coupons" options={{ title: "Coupons" }} />
      <Stack.Screen name="gift-cards" options={{ title: "Gift Cards" }} />
      <Stack.Screen name="campaigns" options={{ title: "Campaigns" }} />
      <Stack.Screen name="subscriptions" options={{ title: "Maintenance Club" }} />
      <Stack.Screen name="out-of-area" options={{ title: "Out-of-Area Requests" }} />
      <Stack.Screen name="reviews" options={{ title: "Reviews" }} />
      <Stack.Screen name="logs" options={{ title: "Trip Logs" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
      <Stack.Screen name="appointment/[id]" options={{ title: "", headerLargeTitle: false }} />
      <Stack.Screen name="customer/[id]" options={{ title: "", headerLargeTitle: false }} />
    </Stack>
  );
}
