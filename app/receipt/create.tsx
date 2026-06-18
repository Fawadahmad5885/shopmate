import AssignToCustomerModal from "@/src/components/AssignToCustomerModal";
import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import ReceiptItem from "@/src/components/ReceiptItem";
import { useAuth } from "@/src/hooks/useAuth";
import { parseSaleNote } from "@/src/lib/financeRecords";
import { inventoryRefetchEvents } from "@/src/lib/inventoryRefetchEvents";
import { supabase } from "@/src/services/supabase";
import { completeSale } from "@/src/services/salesApi";
import {
  fetchInventory,
  type InventoryItemResponse,
} from "@/src/services/inventoryApi";
import { ReceiptItem as ReceiptItemType, ReceiptWithItems } from "@/src/types";
import { useFocusEffect } from "@react-navigation/native";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type UserMeta = { role?: string };

function formatUnit(u: string): string {
  if (u === "l") return "L";
  return u;
}

type CartItem = ReceiptItemType & { inventoryItemId: string };

export default function CreateReceiptScreen() {
  const { user, profileId, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [items, setItems] = useState<CartItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItemResponse[]>([]);
  const [invLoading, setInvLoading] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [selected, setSelected] = useState<InventoryItemResponse | null>(null);
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<ReceiptWithItems | null>(
    null
  );
  const [showAssignCustomer, setShowAssignCustomer] = useState(false);
  const [assignedCustomerName, setAssignedCustomerName] = useState<string | null>(
    null
  );
  const [errors, setErrors] = useState<{
    product?: string;
    quantity?: string;
    price?: string;
  }>({});

  const loadInv = useCallback(async () => {
    if (!user || !isShopkeeper) return;
    setInvLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const rows = await fetchInventory(session.access_token);
      setInventory(rows);
    } catch (e) {
      console.error("load inventory", e);
    } finally {
      setInvLoading(false);
    }
  }, [user, isShopkeeper]);

  useFocusEffect(
    useCallback(() => {
      void loadInv();
    }, [loadInv])
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      if (isShopkeeper) return;
      router.replace("/(tabs)/dashboard");
    }, [user, isShopkeeper])
  );

  if (user && !isShopkeeper) {
    return null;
  }

  const onHand = (row: InventoryItemResponse) =>
    parseFloat(row.quantityOnHand) || 0;

  const validateItem = () => {
    const newErrors: typeof errors = {};
    if (!selected) {
      newErrors.product = "Select a product from stock";
    }
    if (!quantity.trim()) {
      newErrors.quantity = "Quantity is required";
    } else {
      const qty = parseFloat(quantity);
      if (isNaN(qty) || qty <= 0) {
        newErrors.quantity = "Quantity must be greater than 0";
      } else if (selected && qty > onHand(selected) + 1e-6) {
        newErrors.quantity = `Only ${onHand(selected).toFixed(4).replace(/\.?0+$/, "")} available`;
      }
    }
    if (!price.trim()) {
      newErrors.price = "Unit price is required";
    } else {
      const prc = parseFloat(price);
      if (isNaN(prc) || prc < 0) {
        newErrors.price = "Enter a valid price";
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const addItem = () => {
    if (!selected || !validateItem()) return;
    const qty = parseFloat(quantity);
    const prc = parseFloat(price);
    const max = onHand(selected);
    if (qty > max) {
      setErrors({ ...errors, quantity: `Only ${max} available` });
      return;
    }

    const name = `${selected.name} (${formatUnit(selected.unit)})`;
    setItems((prev) => {
      const idx = prev.findIndex((p) => p.inventoryItemId === selected.id);
      if (idx >= 0) {
        const line = prev[idx];
        const combined = line.quantity + qty;
        if (combined > max) {
          setErrors({ quantity: `Total would exceed available (${max})` });
          return prev;
        }
        const next = [...prev];
        next[idx] = {
          ...line,
          quantity: combined,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: `line-${Date.now()}`,
          item_name: name,
          quantity: qty,
          price: prc,
          inventoryItemId: selected.id,
        },
      ];
    });
    setQuantity("");
    setPrice("");
    setErrors({});
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const calculateTotal = () =>
    items.reduce((sum, item) => sum + item.quantity * item.price, 0);

  const handleSave = async () => {
    if (items.length === 0) {
      Alert.alert("Error", "Please add at least one item");
      return;
    }
    if (!user) {
      Alert.alert("Error", "User not authenticated");
      return;
    }
    if (profileLoading) {
      Alert.alert("Please wait", "Loading your profile…");
      return;
    }
    if (!profileId) {
      Alert.alert(
        "Profile missing",
        "Your profile is not set up yet. Check your connection and try again."
      );
      return;
    }

    setSaving(true);
    try {
      const { data: { session }, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError || !session) {
        Alert.alert(
          "Authentication Error",
          "Your session has expired. Please log in again."
        );
        router.replace("/(auth)/login");
        return;
      }

      const now = new Date().toISOString();
      const lines = items.map((it) => ({
        inventoryItemId: it.inventoryItemId,
        quantity: it.quantity,
        unitPrice: it.price,
      }));

      const created = await completeSale(session.access_token, lines, now);
      const total =
        typeof created.amount === "string"
          ? parseFloat(created.amount)
          : Number(created.amount);

      let parsedItems: ReceiptItemType[] = items.map((it, i) => ({
        id: `line-${i}`,
        item_name: it.item_name,
        quantity: it.quantity,
        price: it.price,
        inventory_item_id: it.inventoryItemId,
      }));
      if (created.note) {
        const p = parseSaleNote(created.note);
        if (p?.items?.length) {
          parsedItems = p.items.map((it, i) => ({
            id: `line-${i}`,
            item_name: it.item_name,
            quantity: it.quantity,
            price: it.price,
            inventory_item_id: it.inventory_item_id,
          }));
        }
      }

      setCreatedReceipt({
        id: created.id,
        user_id: created.userId,
        total_amount: total,
        created_at: created.createdAt,
        items: parsedItems,
      });

      void loadInv();
      inventoryRefetchEvents.emit();
      Alert.alert("Success", "Sale saved and stock updated.");
    } catch (error: unknown) {
      console.error("Save sale error:", error);
      const msg = error instanceof Error ? error.message : "Failed to save";
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = () => {
    setItems([]);
    setSelected(null);
    setQuantity("");
    setPrice("");
    setErrors({});
    setCreatedReceipt(null);
    setAssignedCustomerName(null);
    setShowAssignCustomer(false);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (createdReceipt) {
    return (
      <View className="flex-1 bg-gray-50">
        <View className="bg-white border-b border-gray-200 px-6 py-4">
          <TouchableOpacity
            onPress={handleCreateNew}
            className="bg-primary px-6 py-4 rounded-lg items-center flex-row justify-center shadow-md"
            activeOpacity={0.8}
          >
            <FontAwesome name="plus-circle" size={20} color="white" />
            <Text className="text-white font-bold text-lg ml-2">New sale</Text>
          </TouchableOpacity>
        </View>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <View className="px-6 py-6">
            <View className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
              <View className="flex-row items-center mb-2">
                <FontAwesome name="check-circle" size={24} color="#10B981" />
                <Text className="text-green-800 font-bold text-lg ml-2">
                  Sale saved
                </Text>
              </View>
            </View>
            <View className="bg-white rounded-xl p-6 mb-6 shadow-lg border border-gray-200">
              <View className="flex-row justify-between items-start mb-4">
                <View>
                  <Text className="text-2xl font-bold text-gray-900 mb-1">
                    Receipt
                  </Text>
                  <Text className="text-gray-600 text-sm">
                    {formatDate(createdReceipt.created_at)}
                  </Text>
                </View>
                <View className="bg-primary/10 px-3 py-1 rounded-full">
                  <Text className="text-primary font-semibold text-xs">
                    #{createdReceipt.id.slice(0, 8).toUpperCase()}
                  </Text>
                </View>
              </View>
              <View className="border-t border-gray-200 pt-4 mt-4">
                <Text className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">
                  Items
                </Text>
                {createdReceipt.items.map((item, index) => (
                  <View key={index} className="mb-3">
                    <ReceiptItem item={item} />
                  </View>
                ))}
              </View>
              <View className="border-t border-gray-200 pt-4 mt-4">
                <View className="flex-row justify-between items-center bg-gray-50 p-4 rounded-lg">
                  <Text className="text-xl font-semibold text-gray-900">
                    Total
                  </Text>
                  <Text className="text-2xl font-bold text-primary">
                    pkr {createdReceipt.total_amount.toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>
            <View className="gap-3">
              {assignedCustomerName ? (
                <View className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                  <Text className="text-emerald-800 font-semibold text-center">
                    Added to {assignedCustomerName}&apos;s account
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setShowAssignCustomer(true)}
                  className="bg-amber-50 border-2 border-amber-200 rounded-lg p-4 flex-row items-center justify-center"
                  activeOpacity={0.8}
                >
                  <FontAwesome name="user-plus" size={20} color="#D97706" />
                  <Text className="text-amber-900 font-semibold text-base ml-2">
                    Add to customer account
                  </Text>
                </TouchableOpacity>
              )}
              <Button
                title="View all receipts"
                onPress={() => router.push("/(tabs)/receipts")}
                variant="secondary"
              />
              <TouchableOpacity
                onPress={() => router.back()}
                className="bg-gray-200 px-6 py-3 rounded-lg items-center"
              >
                <Text className="text-gray-700 font-semibold">Go back</Text>
              </TouchableOpacity>
            </View>
            {createdReceipt && (
              <AssignToCustomerModal
                visible={showAssignCustomer}
                saleRecordId={createdReceipt.id}
                saleAmount={createdReceipt.total_amount}
                onClose={() => setShowAssignCustomer(false)}
                onAssigned={(name) => setAssignedCustomerName(name)}
              />
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-gray-50"
    >
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-6 py-6">
          <View className="mb-6">
            <Text className="text-3xl font-bold text-gray-900 mb-2">New sale</Text>
            <Text className="text-gray-600 text-sm">
              Sell from your stock. Add stock under the Stock tab first.
            </Text>
          </View>

          {invLoading ? (
            <View className="py-8 items-center">
              <ActivityIndicator size="small" color="#49A99E" />
            </View>
          ) : inventory.length === 0 ? (
            <View className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-6">
              <Text className="text-amber-900 font-semibold mb-2">No stock yet</Text>
              <Text className="text-amber-800 text-sm mb-3">
                Add products (e.g. rice, eggs) with quantity and what you paid, then
                record sales here.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/inventory/add")}
                className="bg-primary py-3 rounded-lg items-center"
              >
                <Text className="text-white font-semibold">Add stock</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {inventory.length > 0 && (
            <View className="bg-white rounded-xl p-5 mb-6 shadow-md border border-gray-200">
              <View className="flex-row items-center mb-4">
                <View className="bg-primary/10 p-2 rounded-lg mr-3">
                  <FontAwesome name="plus-circle" size={20} color="#49A99E" />
                </View>
                <Text className="text-lg font-semibold text-gray-900">Line item</Text>
              </View>

              <Text className="text-gray-600 text-sm mb-2">Product</Text>
              <TouchableOpacity
                onPress={() => setShowPicker(true)}
                className="border border-gray-300 rounded-lg px-4 py-3 mb-3 bg-white"
              >
                <Text
                  className={selected ? "text-gray-900 font-medium" : "text-gray-400"}
                >
                  {selected
                    ? `${selected.name} · ${onHand(selected).toString()} ${formatUnit(
                        selected.unit
                      )} in stock`
                    : "Choose product…"}
                </Text>
              </TouchableOpacity>
              {errors.product ? (
                <Text className="text-red-600 text-sm mb-2">{errors.product}</Text>
              ) : null}

              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Input
                    label="Qty to sell"
                    value={quantity}
                    onChangeText={(text) => {
                      setQuantity(text);
                      if (errors.quantity) setErrors({ ...errors, quantity: undefined });
                    }}
                    placeholder="0"
                    keyboardType="decimal-pad"
                    error={errors.quantity}
                  />
                </View>
                <View className="flex-1">
                  <Input
                    label="Unit price (pkr)"
                    value={price}
                    onChangeText={(text) => {
                      setPrice(text);
                      if (errors.price) setErrors({ ...errors, price: undefined });
                    }}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                    error={errors.price}
                  />
                </View>
              </View>

              <TouchableOpacity
                onPress={addItem}
                className="bg-primary px-4 py-3 rounded-lg items-center mt-2 flex-row justify-center"
                activeOpacity={0.8}
              >
                <FontAwesome name="plus" size={16} color="white" />
                <Text className="text-white font-semibold ml-2">Add to sale</Text>
              </TouchableOpacity>
            </View>
          )}

          <Modal
            visible={showPicker}
            animationType="slide"
            transparent
            onRequestClose={() => setShowPicker(false)}
          >
            <View className="flex-1 justify-end bg-black/50">
              <View className="bg-white rounded-t-2xl p-4 max-h-[70%]">
                <View className="flex-row justify-between items-center mb-3">
                  <Text className="text-lg font-bold">Select product</Text>
                  <Pressable onPress={() => setShowPicker(false)} hitSlop={12}>
                    <Text className="text-primary font-semibold">Done</Text>
                  </Pressable>
                </View>
                <FlatList
                  data={inventory}
                  keyExtractor={(it) => it.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      className="py-3 border-b border-gray-100"
                      onPress={() => {
                        setSelected(item);
                        setShowPicker(false);
                        setErrors((e) => ({ ...e, product: undefined }));
                      }}
                    >
                      <Text className="text-base font-semibold text-gray-900">
                        {item.name}
                      </Text>
                      <Text className="text-sm text-gray-500">
                        {onHand(item)} {formatUnit(item.unit)} · cost avg pkr{" "}
                        {parseFloat(item.averageUnitCost).toFixed(2)} / {formatUnit(item.unit)}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            </View>
          </Modal>

          {items.length > 0 && (
            <View className="mb-6">
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-lg font-semibold text-gray-900">
                  Items ({items.length})
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    Alert.alert("Clear all", "Remove all lines?", [
                      { text: "Cancel", style: "cancel" },
                      { text: "Clear", style: "destructive", onPress: () => setItems([]) },
                    ]);
                  }}
                  className="bg-red-50 px-3 py-1 rounded-lg"
                >
                  <Text className="text-red-600 text-xs font-medium">Clear all</Text>
                </TouchableOpacity>
              </View>
              <View className="bg-white rounded-xl p-4 shadow-md border border-gray-200">
                {items.map((item, index) => (
                  <View key={item.id ?? String(index)} className="mb-2">
                    <ReceiptItem
                      item={item}
                      onRemove={() => removeItem(index)}
                      showRemove
                    />
                  </View>
                ))}
              </View>
            </View>
          )}

          {items.length > 0 && (
            <View className="bg-primary/10 rounded-xl p-6 mb-6 border border-primary/20">
              <View className="flex-row justify-between items-center">
                <Text className="text-2xl font-bold text-gray-900">Total</Text>
                <Text className="text-3xl font-bold text-primary">
                  pkr {calculateTotal().toFixed(2)}
                </Text>
              </View>
            </View>
          )}

          {items.length > 0 && (
            <Button
              title={saving ? "Saving…" : "Complete sale"}
              onPress={handleSave}
              loading={saving}
              disabled={saving}
              className="mb-6"
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
