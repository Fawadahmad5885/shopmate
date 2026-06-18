import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import { profileScreenTheme as T } from "@/src/constants/profileScreenTheme";
import {
  fetchMonthlyBudgetPkr,
  saveMonthlyBudgetPkr,
} from "@/src/lib/monthlyBudgetStorage";
import { useAuth } from "@/src/hooks/useAuth";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import { useNavigation } from "expo-router";
import React, { useCallback, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type UserMeta = { role?: string; name?: string; shop_name?: string };

function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      className="text-xs font-bold uppercase tracking-wider mb-2 ml-0.5"
      style={{ color: T.textFaint }}
    >
      {children}
    </Text>
  );
}

export default function ProfileScreen() {
  const { user, signOut, profileId, profileLoading } = useAuth();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [voiceLanguage, setVoiceLanguage] = useState<"english" | "urdu">(
    "english"
  );

  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";

  const [budgetText, setBudgetText] = useState("");
  const [budgetLoadError, setBudgetLoadError] = useState<string | null>(null);
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetLoaded, setBudgetLoaded] = useState(false);

  const userName =
    user?.user_metadata?.name || user?.email?.split("@")[0] || "User";
  const userEmail = user?.email?.trim() || "";
  const shopName = user?.user_metadata?.shop_name || "My Shop";

  const loadMonthlyBudget = useCallback(async () => {
    if (!profileId || isShopkeeper) {
      setBudgetLoaded(true);
      return;
    }
    setBudgetLoadError(null);
    try {
      const v = await fetchMonthlyBudgetPkr(profileId, user);
      setBudgetText(
        v != null && v > 0 ? String(Math.round(v * 100) / 100) : ""
      );
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not load budget.";
      setBudgetLoadError(message);
    } finally {
      setBudgetLoaded(true);
    }
  }, [profileId, isShopkeeper, user]);

  useFocusEffect(
    useCallback(() => {
      if (profileLoading || !profileId) return;
      void loadMonthlyBudget();
    }, [profileLoading, profileId, loadMonthlyBudget])
  );

  const handleSaveBudget = async () => {
    if (!profileId || isShopkeeper || !user) return;
    const t = budgetText.trim();
    if (t === "") {
      setBudgetSaving(true);
      try {
        await saveMonthlyBudgetPkr(profileId, user, null);
        Alert.alert("Saved", "Monthly budget cleared.");
      } catch (e) {
        const message = e instanceof Error ? e.message : "Save failed";
        Alert.alert("Error", message);
      } finally {
        setBudgetSaving(false);
      }
      return;
    }
    const n = parseFloat(t.replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0) {
      Alert.alert("Invalid amount", "Enter a valid PKR amount or clear the field.");
      return;
    }
    setBudgetSaving(true);
    try {
      await saveMonthlyBudgetPkr(profileId, user, n);
      setBudgetText(String(Math.round(n * 100) / 100));
      Alert.alert("Saved", "Your monthly budget was updated.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Save failed";
      Alert.alert("Error", message);
    } finally {
      setBudgetSaving(false);
    }
  };

  const handleLogout = useCallback(async () => {
    setLoading(true);
    try {
      await signOut();
    } catch (error: unknown) {
      const err = error as { message?: string };
      setLoading(false);
      Alert.alert(
        "Logout Error",
        err?.message || "Failed to logout. Please try again.",
        [{ text: "OK" }]
      );
    }
  }, [signOut]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: "Profile",
      headerTintColor: T.primary,
      headerStyle: { backgroundColor: T.card, borderBottomColor: T.border },
      headerTitleStyle: { color: T.text, fontWeight: "600" },
      headerRight: () => (
        <TouchableOpacity
          onPress={handleLogout}
          disabled={loading}
          accessibilityLabel="Sign out"
          style={{
            marginRight: 4,
            minWidth: 48,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            className="rounded-full items-center justify-center"
            style={{
              backgroundColor: T.dangerSoft,
              width: 44,
              height: 44,
            }}
          >
            {loading ? (
              <ActivityIndicator color={T.danger} size="small" />
            ) : (
              <FontAwesome name="sign-out" size={22} color={T.danger} />
            )}
          </View>
        </TouchableOpacity>
      ),
    });
  }, [navigation, loading, handleLogout]);

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (!result.canceled && result.assets[0]) {
        setProfileImage(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert("Error", "Failed to pick image");
      console.error(error);
    }
  };

  const handleEditProfile = () => {
    Alert.alert("Edit Profile", "Profile editing feature coming soon!");
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: T.bg }}
      edges={["bottom"]}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="px-5 mt-3">
          <SectionLabel>Account</SectionLabel>
          <View
            className="rounded-2xl overflow-hidden border"
            style={[T.shadow, { backgroundColor: T.card, borderColor: T.border }]}
          >
            <View className="p-5 items-center" style={{ borderBottomWidth: 1, borderBottomColor: T.border }}>
              <View className="relative">
                <View
                  className="w-28 h-28 rounded-full items-center justify-center overflow-hidden"
                  style={{
                    borderWidth: 3,
                    borderColor: T.primarySoft,
                    backgroundColor: T.bg,
                  }}
                >
                  {profileImage ? (
                    <Image
                      source={{ uri: profileImage }}
                      className="w-full h-full"
                      resizeMode="cover"
                    />
                  ) : (
                    <Text className="text-4xl font-bold" style={{ color: T.primary }}>
                      {userName.charAt(0).toUpperCase()}
                    </Text>
                  )}
                </View>
                <TouchableOpacity
                  onPress={handlePickImage}
                  className="absolute bottom-0 right-0 w-9 h-9 rounded-full items-center justify-center"
                  style={{ backgroundColor: T.primary }}
                >
                  <FontAwesome name="camera" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={handlePickImage} className="mt-3" activeOpacity={0.7}>
                <Text className="text-sm font-semibold" style={{ color: T.primary }}>
                  Change photo
                </Text>
              </TouchableOpacity>
            </View>

            <View className="p-5 gap-1">
              <View className="flex-row items-center justify-between mb-1">
                <Text style={{ color: T.textMuted }} className="text-sm">
                  Name
                </Text>
                <View
                  className="px-2.5 py-0.5 rounded-full"
                  style={{ backgroundColor: T.primaryMuted }}
                >
                  <Text className="text-xs font-bold" style={{ color: T.primary }}>
                    {isShopkeeper ? "Shop" : "Personal"}
                  </Text>
                </View>
              </View>
              <Text className="text-lg font-semibold" style={{ color: T.text }}>
                {userName}
              </Text>
              {userEmail ? (
                <Text
                  className="text-sm mt-2"
                  numberOfLines={1}
                  style={{ color: T.textMuted }}
                >
                  {userEmail}
                </Text>
              ) : null}
              {isShopkeeper && (
                <View className="mt-4 pt-4" style={{ borderTopWidth: 1, borderTopColor: T.border }}>
                  <Text style={{ color: T.textMuted }} className="text-sm mb-1">
                    Shop
                  </Text>
                  <Text className="text-base font-semibold" style={{ color: T.text }}>
                    {shopName}
                  </Text>
                </View>
              )}
            </View>
            <View className="px-5 pb-5">
              <TouchableOpacity
                onPress={handleEditProfile}
                className="rounded-xl py-3.5 flex-row items-center justify-center border"
                style={{ backgroundColor: T.bg, borderColor: T.border }}
                activeOpacity={0.8}
              >
                <FontAwesome name="pencil" size={15} color={T.primary} />
                <Text className="font-semibold ml-2" style={{ color: T.primary }}>
                  Edit profile
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {!isShopkeeper && (
          <View className="px-5 mt-5">
            <SectionLabel>Budget</SectionLabel>
            <View
              className="rounded-2xl border flex-row overflow-hidden"
              style={[T.shadow, { backgroundColor: T.card, borderColor: T.border }]}
            >
              <View className="w-1.5" style={{ backgroundColor: T.primary }} />
              <View className="flex-1 p-5">
                <View className="flex-row items-center gap-3">
                  <View
                    className="w-10 h-10 rounded-xl items-center justify-center"
                    style={{ backgroundColor: T.primaryMuted }}
                  >
                    <FontAwesome name="pie-chart" size={18} color={T.primary} />
                  </View>
                  <Text className="text-base font-bold flex-1" style={{ color: T.text }}>
                    Monthly cap (PKR)
                  </Text>
                </View>

                {!budgetLoaded ? (
                  <View className="py-6 items-center mt-2">
                    <ActivityIndicator color={T.primary} size="small" />
                  </View>
                ) : (
                  <View className="mt-3">
                    {budgetLoadError && (
                      <View
                        className="border rounded-xl p-3 mb-3"
                        style={{ backgroundColor: "#fffbeb", borderColor: "#fde68a" }}
                      >
                        <Text className="text-xs" style={{ color: "#92400e" }}>
                          {budgetLoadError}
                        </Text>
                      </View>
                    )}
                    <Input
                      label="Amount"
                      value={budgetText}
                      onChangeText={setBudgetText}
                      placeholder="0"
                      keyboardType="decimal-pad"
                    />
                    <Text className="text-xs mb-3 -mt-1" style={{ color: T.textFaint }}>
                      Clear to disable on Home
                    </Text>
                    <Button
                      title={budgetSaving ? "Saving…" : "Save"}
                      onPress={handleSaveBudget}
                      loading={budgetSaving}
                      disabled={budgetSaving}
                    />
                  </View>
                )}
              </View>
            </View>
          </View>
        )}

        <View className="px-5 mt-5">
          <SectionLabel>Voice</SectionLabel>
          <View
            className="rounded-2xl border p-2"
            style={[T.shadow, { backgroundColor: T.card, borderColor: T.border }]}
          >
            <View className="flex-row p-1 rounded-xl" style={{ backgroundColor: T.bg }}>
              <TouchableOpacity
                onPress={() => setVoiceLanguage("english")}
                className="flex-1 flex-row items-center justify-center py-3 rounded-lg gap-2"
                style={
                  voiceLanguage === "english"
                    ? { backgroundColor: T.card, shadowColor: T.text, shadowOpacity: 0.06, shadowRadius: 4 }
                    : undefined
                }
                activeOpacity={0.9}
              >
                <FontAwesome
                  name="globe"
                  size={16}
                  color={voiceLanguage === "english" ? T.primary : T.textFaint}
                />
                <Text
                  className="font-bold"
                  style={{ color: voiceLanguage === "english" ? T.text : T.textMuted }}
                >
                  English
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setVoiceLanguage("urdu")}
                className="flex-1 flex-row items-center justify-center py-3 rounded-lg gap-2"
                style={
                  voiceLanguage === "urdu"
                    ? { backgroundColor: T.card, shadowColor: T.text, shadowOpacity: 0.06, shadowRadius: 4 }
                    : undefined
                }
                activeOpacity={0.9}
              >
                <FontAwesome
                  name="globe"
                  size={16}
                  color={voiceLanguage === "urdu" ? T.primary : T.textFaint}
                />
                <Text
                  className="font-bold"
                  style={{ color: voiceLanguage === "urdu" ? T.text : T.textMuted }}
                >
                  اردو
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
