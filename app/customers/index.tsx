import Input from "@/src/components/Input";
import { useAuth } from "@/src/hooks/useAuth";
import {
  createCustomer,
  fetchCustomers,
  type ShopCustomerResponse,
} from "@/src/services/customersApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type UserMeta = { role?: string };

function formatPkr(n: number) {
  return `PKR ${n.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function CustomerRow({ item }: { item: ShopCustomerResponse }) {
  const bal = parseFloat(item.accountBalance) || 0;
  return (
    <Pressable
      onPress={() => router.push(`/customers/${item.id}`)}
      className="mb-3"
      style={({ pressed }) => ({ opacity: pressed ? 0.96 : 1 })}
    >
      <View className="rounded-2xl bg-white border border-slate-200 p-4 flex-row items-center">
        <View className="w-12 h-12 rounded-full bg-primary/15 items-center justify-center mr-3">
          <Text className="text-primary font-bold text-lg">
            {item.name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View className="flex-1">
          <Text className="text-lg font-bold text-slate-900" numberOfLines={1}>
            {item.name}
          </Text>
          {item.phone ? (
            <Text className="text-sm text-slate-500">{item.phone}</Text>
          ) : null}
          <Text className="text-xs text-slate-400 mt-1">
            On-account {formatPkr(bal)}
          </Text>
        </View>
        <FontAwesome name="chevron-right" size={14} color="#94a3b8" />
      </View>
    </Pressable>
  );
}

export default function CustomersScreen() {
  const { user } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";

  const [customers, setCustomers] = useState<ShopCustomerResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const rows = await fetchCustomers(session.access_token);
      setCustomers(rows);
    } catch (e) {
      console.error("customers load", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isShopkeeper) {
        router.replace("/(tabs)/dashboard");
        return;
      }
      setLoading(true);
      void load();
    }, [isShopkeeper, load])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load();
  };

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setNotes("");
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert("Name required", "Enter the customer name.");
      return;
    }
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        Alert.alert("Session expired", "Please log in again.");
        return;
      }
      await createCustomer(session.access_token, {
        name: trimmed,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setShowAdd(false);
      resetForm();
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not save customer";
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  if (!isShopkeeper) return null;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["bottom"]}>
      <View className="px-5 pt-2 pb-3 flex-row items-center justify-between">
        <Text className="text-slate-600 text-sm flex-1 pr-3">
          Register buyers and track on-account sales from receipts.
        </Text>
        <TouchableOpacity
          onPress={() => {
            resetForm();
            setShowAdd(true);
          }}
          className="bg-primary px-4 py-2.5 rounded-xl flex-row items-center"
        >
          <FontAwesome name="plus" size={14} color="#fff" />
          <Text className="text-white font-semibold ml-2">Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {loading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#49A99E" />
          </View>
        ) : customers.length === 0 ? (
          <View className="bg-white rounded-2xl p-8 border border-slate-100 items-center mt-4">
            <FontAwesome name="users" size={32} color="#CBD5E1" />
            <Text className="text-slate-600 text-center mt-3">
              No customers yet. Tap Add to register your first customer.
            </Text>
          </View>
        ) : (
          customers.map((c) => <CustomerRow key={c.id} item={c} />)
        )}
        <View className="h-8" />
      </ScrollView>

      <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 bg-white"
        >
          <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
            <View className="px-5 pt-4 flex-row justify-between items-center border-b border-slate-100 pb-3">
              <Text className="text-xl font-bold text-slate-900">New customer</Text>
              <Pressable onPress={() => setShowAdd(false)}>
                <FontAwesome name="times" size={22} color="#64748b" />
              </Pressable>
            </View>
            <ScrollView className="px-5 pt-4" keyboardShouldPersistTaps="handled">
              <Input label="Name" value={name} onChangeText={setName} placeholder="Full name" />
              <Input
                label="Phone"
                value={phone}
                onChangeText={setPhone}
                placeholder="Optional"
                keyboardType="phone-pad"
              />
              <Input
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="Optional"
                keyboardType="email-address"
              />
              <Input
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                placeholder="Optional"
              />
              <TouchableOpacity
                onPress={() => void handleCreate()}
                disabled={saving}
                className="bg-primary py-4 rounded-xl items-center mt-2 mb-8"
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-white font-bold text-base">Save customer</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
