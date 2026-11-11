import { Stack } from "expo-router";
import { mobileTheme } from "../src/brand/theme";

export default function Layout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: mobileTheme.background },
        headerTintColor: mobileTheme.text,
        headerTitleStyle: { fontWeight: "600" },
        contentStyle: { backgroundColor: mobileTheme.background },
      }}
    />
  );
}
