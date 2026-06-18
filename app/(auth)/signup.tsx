import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import { useAuth } from "@/src/hooks/useAuth";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Image, ScrollView, Text, TouchableOpacity, View } from "react-native";

type Role = "USER" | "SHOPKEEPER";

export default function SignupScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("USER");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    shopName?: string;
    email?: string;
    password?: string;
    role?: string;
  }>({});
  const { signUp } = useAuth();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const validate = () => {
    const newErrors: {
      name?: string;
      phone?: string;
      shopName?: string;
      email?: string;
      password?: string;
      role?: string;
    } = {};

    // Trim email for validation
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      newErrors.email = "Email is invalid";
    }

    if (!password) {
      newErrors.password = "Password is required";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters (Supabase default)";
    } else if (password.length > 72) {
      newErrors.password = "Password must be less than 72 characters";
    }

    // Shop name is only required for shopkeepers
    if (role === "SHOPKEEPER" && !shopName.trim()) {
      newErrors.shopName = "Shop name is required for shopkeepers";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSignup = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      // Trim email before sending to Supabase
      const trimmedEmail = email.trim();
      const result = await signUp(
        trimmedEmail,
        password,
        name.trim(),
        role,
        shopName.trim(),
        phone.trim()
      );

      // No session: email confirmation required — user must verify then log in.
      if (result.user && !result.session) {
        Alert.alert(
          "Check Your Email",
          "We've sent you a confirmation email. Please check your inbox and click the verification link to activate your account. Then you can login.",
          [
            {
              text: "OK",
              onPress: () => router.replace("/(auth)/login"),
            },
          ]
        );
      } else if (result.session) {
        // Match login flow: explicit replace to Home after Supabase sets the session so the
        // main stack mounts on the dashboard (avoids staying on auth UI until the next render).
        setTimeout(() => {
          router.replace("/(tabs)/dashboard");
        }, 0);
      } else {
        Alert.alert(
          "Signup",
          "We could not finish creating your session. Check your network and try again, or use Login if you already have an account."
        );
      }
    } catch (error: any) {
      const errorMsg = error?.message || error?.originalError?.message || "";
      const normalizedMsg = errorMsg.toLowerCase();
      const reasons: string[] = Array.isArray(error?.weakPasswordReasons)
        ? error.weakPasswordReasons
        : [];
      const status = error?.status ?? error?.statusCode;
      const code = String(error?.code ?? "");

      if (
        status === 429 ||
        code === "429" ||
        normalizedMsg.includes("too many requests") ||
        normalizedMsg.includes("rate limit")
      ) {
        Alert.alert(
          "Too Many Requests",
          "Too many signup attempts. Please wait a few minutes, then try again."
        );
        return;
      }

      if (
        code === "client_validation" ||
        code === "weak_password" ||
        reasons.length > 0 ||
        normalizedMsg.includes("password")
      ) {
        setErrors({ ...errors, password: "Does not meet password requirements" });
        const reasonText = reasons.length ? `\n\nRules: ${reasons.join(", ")}` : "";
        Alert.alert(
          "Password not accepted",
          (errorMsg || "Use a stronger password.") + reasonText
        );
        return;
      }

      if (
        normalizedMsg.includes("already registered") ||
        normalizedMsg.includes("already been registered") ||
        normalizedMsg.includes("user already registered")
      ) {
        Alert.alert(
          "Account Exists",
          "An account with this email already exists. Please try logging in instead.",
          [{ text: "Go to Login", onPress: () => router.replace("/(auth)/login") }, { text: "OK" }]
        );
        return;
      }

      if (status === 422 || code === "422") {
        if (normalizedMsg.includes("email")) {
          setErrors({ ...errors, email: "Please check your email address" });
        }
        Alert.alert("Validation Error", errorMsg || "Invalid signup information.");
        return;
      }

      Alert.alert("Signup Failed", errorMsg || "Failed to create account");
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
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
          Create account
        </Text>
        <Text className="text-gray-600 text-center mt-1 mb-8">
          Join Shopmate and get started
        </Text>

        <View className="bg-white rounded-2xl px-5 py-6 border border-gray-100 shadow-sm">
          <Input
            label="Name (Optional)"
            value={name}
            onChangeText={setName}
            placeholder="Enter your name"
            error={errors.name}
          />

          <Input
            label="Phone Number (Optional)"
            value={phone}
            onChangeText={(text) => {
              const digitsOnly = text.replace(/\D/g, "");
              setPhone(digitsOnly);
              if (errors.phone) {
                setErrors({ ...errors, phone: undefined });
              }
            }}
            placeholder="Enter your phone number"
            keyboardType="phone-pad"
            error={errors.phone}
          />

          <View className="mb-4">
            <Text className="text-gray-700 text-sm font-medium mb-2">
              Account Type
            </Text>
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  setRole("USER");
                  if (errors.role) {
                    setErrors({ ...errors, role: undefined });
                  }
                }}
                className={`flex-1 border rounded-lg px-4 py-3 ${
                  role === "USER" ? "border-primary bg-primary/10" : "border-gray-300 bg-white"
                }`}
              >
                <Text
                  className={`text-center font-medium ${
                    role === "USER" ? "text-primary" : "text-gray-700"
                  }`}
                >
                  Personal
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setRole("SHOPKEEPER");
                  if (errors.role) {
                    setErrors({ ...errors, role: undefined });
                  }
                }}
                className={`flex-1 border rounded-lg px-4 py-3 ${
                  role === "SHOPKEEPER"
                    ? "border-primary bg-primary/10"
                    : "border-gray-300 bg-white"
                }`}
              >
                <Text
                  className={`text-center font-medium ${
                    role === "SHOPKEEPER" ? "text-primary" : "text-gray-700"
                  }`}
                >
                  Business
                </Text>
              </TouchableOpacity>
            </View>
            {errors.role && (
              <Text className="text-red-500 text-sm mt-1">{errors.role}</Text>
            )}
          </View>

          {role === "SHOPKEEPER" && (
            <Input
              label="Shop Name"
              value={shopName}
              onChangeText={(text) => {
                setShopName(text);
                if (errors.shopName) {
                  setErrors({ ...errors, shopName: undefined });
                }
              }}
              placeholder="Enter your shop name"
              error={errors.shopName}
            />
          )}

          <Input
            label="Email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email) {
                setErrors({ ...errors, email: undefined });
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
            title="Sign Up"
            onPress={handleSignup}
            loading={loading}
            className="mt-2"
          />

          <View className="mt-6 flex-row justify-center">
            <Text className="text-gray-600">Already have an account? </Text>
            <Text
              className="text-primary font-semibold"
              onPress={() => router.back()}
            >
              Login
            </Text>
          </View>

          <Text className="text-xs text-gray-400 text-center mt-5">
            Your details are protected and securely stored
          </Text>
        </View>

        <View className="mt-6 px-2">
          <Text className="text-xs text-gray-500 text-center leading-5">
            By creating an account, you agree to provide accurate information and keep your
            account secure.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
