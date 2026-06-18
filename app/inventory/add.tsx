import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import { useAuth } from "@/src/hooks/useAuth";
import {
  fetchInventory,
  restockInventory,
  type InventoryItemResponse,
  type InventoryUnitApi,
} from "@/src/services/inventoryApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useLocalSearchParams, router, useFocusEffect } from "expo-router";
import React, { useCallback, useState, useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const UNITS: { value: InventoryUnitApi; label: string }[] = [
  { value: "kg", label: "Kilograms (kg)" },
  { value: "l", label: "Liters (L)" },
  { value: "pcs", label: "Pieces" },
];

type UserMeta = { role?: string };

export default function AddStockScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const preselectId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<InventoryUnitApi>("kg");
  const [quantity, setQuantity] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    quantity?: string;
    totalCost?: string;
  }>({});
  const [existing, setExisting] = useState<InventoryItemResponse | null>(null);
  const [loading, setLoading] = useState(!!preselectId);

  useEffect(() => {
    if (!user) return;
    if (!isShopkeeper) {
      router.replace("/(tabs)/dashboard");
    }
  }, [user, isShopkeeper]);

  const load = useCallback(async () => {
    if (!preselectId || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const rows = await fetchInventory(session.access_token);
      const found = rows.find((r) => r.id === preselectId) ?? null;
      setExisting(found);
      if (found) {
        setName(found.name);
        setUnit(found.unit);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [preselectId, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (user && !isShopkeeper) {
    return null;
  }

  const validate = () => {
    const e: typeof errors = {};
    if (!existing) {
      if (!name.trim()) e.name = "Name is required";
    }
    if (!quantity.trim()) e.quantity = "Enter quantity";
    else {
      const q = parseFloat(quantity);
      if (isNaN(q) || q <= 0) e.quantity = "Must be greater than 0";
    }
    if (!totalCost.trim()) e.totalCost = "Enter total cost for this lot";
    else {
      const t = parseFloat(totalCost);
      if (isNaN(t) || t <= 0) e.totalCost = "Must be greater than 0";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSave = async () => {
    if (!validate() || !user) return;
    if (profileLoading) {
      Alert.alert("Please wait", "Loading profile…");
      return;
    }
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/(auth)/login");
        return;
      }
      const q = parseFloat(quantity);
      const cost = parseFloat(totalCost);
      if (existing) {
        await restockInventory(session.access_token, {
          inventoryItemId: existing.id,
          quantity: q,
          totalCost: cost,
        });
      } else {
        await restockInventory(session.access_token, {
          name: name.trim(),
          unit,
          quantity: q,
          totalCost: cost,
        });
      }
      Alert.alert("Done", "Stock updated.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed";
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator color="#49A99E" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-gray-50"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView className="flex-1 px-6 py-6">
        <View className="flex-row items-center mb-2">
          <View className="bg-primary/10 p-2 rounded-lg mr-3">
            <FontAwesome name="cubes" size={22} color="#49A99E" />
          </View>
          <View>
            <Text className="text-2xl font-bold text-gray-900">Add stock</Text>
            <Text className="text-gray-600 text-sm mt-1">
              Quantity you received and what you paid in total
            </Text>
          </View>
        </View>

        {existing && (
          <View className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
            <Text className="text-blue-900 text-sm">
              Restocking: <Text className="font-bold">{existing.name}</Text> (
              {existing.unit === "l" ? "L" : existing.unit} on hand:{" "}
              {parseFloat(existing.quantityOnHand).toString()})
            </Text>
          </View>
        )}

        {!existing && (
          <>
            <Input
              label="Product name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Basmati rice"
              error={errors.name}
            />
            <Text className="text-gray-700 font-medium mb-2">Unit</Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {UNITS.map((u) => (
                <TouchableOpacity
                  key={u.value}
                  onPress={() => setUnit(u.value)}
                  className={`px-4 py-2 rounded-lg border ${
                    unit === u.value
                      ? "bg-primary border-primary"
                      : "bg-white border-gray-300"
                  }`}
                >
                  <Text
                    className={unit === u.value ? "text-white font-semibold" : "text-gray-800"}
                  >
                    {u.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <Input
          label="Quantity (add to stock)"
          value={quantity}
          onChangeText={setQuantity}
          placeholder="0"
          keyboardType="decimal-pad"
          error={errors.quantity}
        />
        <Input
          label="Total you paid (pkr) for this quantity"
          value={totalCost}
          onChangeText={setTotalCost}
          placeholder="0.00"
          keyboardType="decimal-pad"
          error={errors.totalCost}
        />

        <Text className="text-xs text-gray-500 mb-4">
          We use this to keep an average cost per unit. Sales reduce quantity and
          we compute profit on the home page.
        </Text>

        <Button title={saving ? "Saving…" : "Save stock"} onPress={onSave} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
