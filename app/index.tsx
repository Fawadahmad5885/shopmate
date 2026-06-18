import { useAuth } from "@/src/hooks/useAuth";
import { router } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

export default function SplashScreen() {
  const { user, loading } = useAuth();

  useEffect(() => {
    // Wait for auth check to complete before redirecting
    if (!loading) {
      if (user) {
        // User is authenticated, go to home
        router.replace("/(tabs)/dashboard");
      } else {
        // No user, go to login screen
        router.replace("/(auth)/login");
      }
    }
    // Only redirect when loading is false to ensure auth state is checked
  }, [user, loading]);

  return (
    <View className="flex-1 items-center justify-center bg-white">
      <ActivityIndicator size="large" color="#49A99E" />
    </View>
  );
}
