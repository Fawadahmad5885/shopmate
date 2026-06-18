import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import { useAuth } from "@/src/hooks/useAuth";
import { router } from "expo-router";
import React, { useState } from "react";
import { Alert, Image, ScrollView, Text, View } from "react-native";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );
  const { signIn } = useAuth();

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = "Email is invalid";
    }
    if (!password) {
      newErrors.password = "Password is required";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (!validate()) return;

    setLoading(true);
    // Clear previous authentication errors
    setErrors({});
    try {
      await signIn(email, password);
      router.replace("/(tabs)/dashboard");
    } catch (error: any) {
      // Handle rate limiting (429 Too Many Requests)
      if (error.status === 429 || error.message?.includes("429")) {
        Alert.alert(
          "Too Many Requests",
          "You've made too many login attempts. Please wait a few minutes before trying again."
        );
      } else if (
        error.message?.includes("Email not confirmed") ||
        error.message?.includes("email not confirmed") ||
        error.message?.includes("not confirmed")
      ) {
        Alert.alert(
          "Email Not Verified",
          "Please check your email and click the verification link before logging in. Check your spam folder if you don't see it.",
          [
            {
              text: "Resend Email",
              onPress: async () => {
                try {
                  const { supabase } = await import("@/src/services/supabase");
                  await supabase.auth.resend({
                    type: "signup",
                    email: email,
                  });
                  Alert.alert(
                    "Email Sent",
                    "Verification email has been resent!"
                  );
                } catch (err: any) {
                  Alert.alert("Error", err.message || "Failed to resend email");
                }
              },
            },
            { text: "OK" },
          ]
        );
      } else if (
        error.message?.includes("Invalid login credentials") ||
        error.message?.includes("Invalid email or password") ||
        error.message?.includes("user not found") ||
        error.message?.includes("password incorrect") ||
        error.message?.includes("incorrect password")
      ) {
        // Display error below the password field
        setErrors({
          password: "Invalid email or password. Please check your credentials.",
        });
      } else {
        Alert.alert(
          "Login Failed",
          error.message || "Invalid email or password"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View className="flex-1 px-6 py-10 justify-center">
        <Image
          source={require("../../assets/images/shop-mate-logo.png")}
          style={{ width: 200, height: 52, alignSelf: "center", marginBottom: 12 }}
          resizeMode="contain"
        />

        <Text className="text-2xl font-bold text-gray-900 text-center">
          Welcome back
        </Text>
        <Text className="text-gray-600 text-center mt-1 mb-8">
          Login to continue to your dashboard
        </Text>

        <View className="bg-white rounded-2xl px-5 py-6 border border-gray-100 shadow-sm">
          <Input
            label="Email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) {
                setErrors({ ...errors, email: undefined });
              }
              // Clear password error when user starts typing email
              if (errors.password && errors.password.includes("Invalid email or password")) {
                setErrors({ ...errors, password: undefined });
              }
            }}
            placeholder="Enter your email"
            keyboardType="email-address"
            error={errors.email}
          />

          <Input
            label="Password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (errors.password) {
                setErrors({ ...errors, password: undefined });
              }
            }}
            placeholder="Enter your password"
            secureTextEntry
            error={errors.password}
          />

          <Button
            title="Login"
            onPress={handleLogin}
            loading={loading}
            className="mt-2"
          />

          <View className="mt-6 flex-row justify-center">
            <Text className="text-gray-600">Don't have an account? </Text>
            <Text
              className="text-primary font-semibold"
              onPress={() => router.push("/(auth)/signup")}
            >
              Sign up
            </Text>
          </View>

          <Text className="text-xs text-gray-400 text-center mt-5">
            Secure login powered by Supabase
          </Text>
        </View>

        <View className="mt-6 px-2">
          <Text className="text-xs text-gray-500 text-center leading-5">
            By continuing, you agree to use your account responsibly and keep your login details
            private.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
