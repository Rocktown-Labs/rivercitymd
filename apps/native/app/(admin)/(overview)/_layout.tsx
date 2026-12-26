import { Stack } from "expo-router";

import { useAdminStackOptions } from "@/components/admin/stack";

export const unstable_settings = { initialRouteName: "index" };

export default function Layout() {
  const screenOptions = useAdminStackOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: "Overview" }} />
      <Stack.Screen name="payments" options={{ title: "Payments & Invoices" }} />
      <Stack.Screen name="logs" options={{ title: "Trip Logs" }} />
      <Stack.Screen name="reviews" options={{ title: "Reviews" }} />
      <Stack.Screen name="appointment/[id]" options={{ title: "", headerLargeTitle: false }} />
      <Stack.Screen name="customer/[id]" options={{ title: "", headerLargeTitle: false }} />
    </Stack>
  );
}
