// app/_layout.tsx

import FontAwesome from "@expo/vector-icons/FontAwesome";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import "react-native-reanimated";
import "../global.css";

import { primary } from "@/constants/Colors";
import { useColorScheme } from "@/components/useColorScheme";
import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { router } from "expo-router";
import { Pressable } from "react-native";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    ...FontAwesome.font,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { user, loading } = useAuth();

  if (loading) return null;

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      {!user ? (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
        </Stack>
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="receipt/create"
            options={{
              title: "Create receipt",
              headerShown: true,
              headerBackTitle: "Back",
              headerStyle: { backgroundColor: "#fff" },
              headerTintColor: primary,
              headerTitleStyle: { color: "#111827", fontWeight: "600" },
            }}
          />
          <Stack.Screen
            name="receipt/preview"
            options={{
              title: "Receipt",
              headerShown: true,
              headerBackTitle: "Back",
              headerStyle: { backgroundColor: "#fff" },
              headerTintColor: primary,
              headerTitleStyle: { color: "#111827", fontWeight: "600" },
            }}
          />
          <Stack.Screen
            name="receipt/edit"
            options={{
              title: "Edit",
              headerShown: true,
              headerBackTitle: "Back",
              headerStyle: { backgroundColor: "#fff" },
              headerTintColor: primary,
              headerTitleStyle: { color: "#111827", fontWeight: "600" },
            }}
          />
          <Stack.Screen
            name="voice"
            options={{
              title: "Voice entry",
              headerShown: true,
              headerBackTitle: "Back",
              headerStyle: { backgroundColor: "#fff" },
              headerTintColor: primary,
              headerTitleStyle: { color: "#111827", fontWeight: "600" },
              headerLeft: () => (
                <Pressable
                  onPress={() => {
                    if (router.canGoBack()) {
                      router.back();
                      return;
                    }
                    router.replace("/(tabs)/dashboard");
                  }}
                  hitSlop={10}
                  style={{ paddingHorizontal: 6, paddingVertical: 4 }}
                >
                  <FontAwesome name="chevron-left" size={18} color={primary} />
                </Pressable>
              ),
            }}
          />
          <Stack.Screen
            name="scan"
            options={{
              title: "Scan receipt",
              headerShown: true,
              headerBackTitle: "Back",
              headerStyle: { backgroundColor: "#fff" },
              headerTintColor: primary,
              headerTitleStyle: { color: "#111827", fontWeight: "600" },
            }}
          />
          <Stack.Screen name="inventory" options={{ headerShown: false }} />
          <Stack.Screen name="customers" options={{ headerShown: false }} />
        </Stack>
      )}
    </ThemeProvider>
  );
}
