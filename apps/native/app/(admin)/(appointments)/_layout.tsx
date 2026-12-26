import { Stack } from "expo-router";

import { useAdminStackOptions } from "@/components/admin/stack";

export const unstable_settings = { initialRouteName: "appointments" };

export default function Layout() {
  const screenOptions = useAdminStackOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="appointments" options={{ title: "Appointments" }} />
      <Stack.Screen name="appointment/[id]" options={{ title: "", headerLargeTitle: false }} />
      <Stack.Screen name="customer/[id]" options={{ title: "", headerLargeTitle: false }} />
    </Stack>
  );
}
