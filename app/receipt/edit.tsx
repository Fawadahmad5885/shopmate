import Button from "@/src/components/Button";
import Input from "@/src/components/Input";
import ReceiptItem from "@/src/components/ReceiptItem";
import { useAuth } from "@/src/hooks/useAuth";
import {
  amountToNumber,
  buildSaleNotePayload,
  buildVoiceExpenseNotePayload,
  financeRowToReceiptWithItems,
} from "@/src/lib/financeRecords";
import { updateFinanceRecord } from "@/src/lib/financeRecordMutations";
import { ReceiptItem as ReceiptItemType } from "@/src/types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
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
import { supabase } from "@/src/services/supabase";

export default function EditReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profileId, profileLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ReceiptItemType[]>([]);
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState("");
  const [isExpense, setIsExpense] = useState(false);
  const [recordId, setRecordId] = useState<string | null>(null);

  const [errors, setErrors] = useState<{
    itemName?: string;
    quantity?: string;
    price?: string;
  }>({});

  const load = useCallback(async () => {
    if (!id || !profileId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: row, error: rowError } = await supabase
        .from("finance_records")
        .select(
          "id, user_id, amount, created_at, note, record_type, category"
        )
        .eq("id", id)
        .eq("user_id", profileId)
        .maybeSingle();

      if (rowError) throw rowError;
      if (!row) {
        setRecordId(null);
        return;
      }

      setRecordId(row.id);
      setIsExpense(row.record_type === "expense");
      setExpenseCategory(
        typeof row.category === "string" ? row.category : ""
      );

      const withItems = financeRowToReceiptWithItems({
        id: row.id,
        user_id: row.user_id,
        amount: row.amount,
        created_at: row.created_at,
        note: row.note,
      });

      if (withItems.items.length > 0) {
        setItems(
          withItems.items.map((it) => ({
            item_name: it.item_name,
            quantity: it.quantity,
            price: it.price,
          }))
        );
      } else {
        const amount = amountToNumber(row.amount);
        if (amount > 0) {
          setItems([
            {
              item_name: "Entry",
              quantity: 1,
              price: amount,
            },
          ]);
        }
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load";
      Alert.alert("Error", message);
      router.back();
    } finally {
      setLoading(false);
    }
  }, [id, profileId]);

  useEffect(() => {
    if (profileLoading) return;
    if (!id || !profileId) {
      setLoading(false);
      return;
    }
    void load();
  }, [id, profileId, profileLoading, load]);

  const validateItem = () => {
    const newErrors: typeof errors = {};
    if (!itemName.trim()) newErrors.itemName = "Item name is required";
    if (!quantity.trim()) {
      newErrors.quantity = "Quantity is required";
    } else {
      const qty = parseFloat(quantity);
      if (isNaN(qty) || qty <= 0) {
        newErrors.quantity = "Quantity must be greater than 0";
      }
    }
    if (!price.trim()) {
      newErrors.price = "Price is required";
    } else {
      const prc = parseFloat(price);
      if (isNaN(prc) || prc <= 0) {
        newErrors.price = "Price must be greater than 0";
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const addItem = () => {
    if (!validateItem()) return;
    const qty = parseFloat(quantity);
    const prc = parseFloat(price);
    setItems([
      ...items,
      { item_name: itemName.trim(), quantity: qty, price: prc },
    ]);
    setItemName("");
    setQuantity("");
    setPrice("");
    setErrors({});
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const calculateTotal = () =>
    items.reduce((sum, item) => sum + item.quantity * item.price, 0);

  const buildNote = (): string | null => {
    if (items.length === 0) return null;
    if (isExpense) {
      return buildVoiceExpenseNotePayload(items);
    }
    return buildSaleNotePayload(items);
  };

  const handleSave = async () => {
    if (items.length === 0) {
      Alert.alert("Error", "Add at least one line item");
      return;
    }
    if (!recordId || !profileId) {
      Alert.alert("Error", "Not ready to save");
      return;
    }

    const total = calculateTotal();
    if (total <= 0) {
      Alert.alert("Error", "Total must be greater than zero");
      return;
    }

    setSaving(true);
    try {
      const note = buildNote();
      const payload: Parameters<typeof updateFinanceRecord>[2] = {
        amount: total,
        note,
      };
      if (isExpense && expenseCategory.trim()) {
        payload.category = expenseCategory.trim();
      }

      await updateFinanceRecord(recordId, profileId, payload);
      Alert.alert("Saved", "Your changes were updated.", [
        { text: "OK", onPress: () => router.replace(`/receipt/preview?id=${recordId}`) },
      ]);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Update failed";
      Alert.alert("Error", message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator size="large" color="#49A99E" />
        <Text className="text-gray-500 text-sm mt-3">Loading…</Text>
      </View>
    );
  }

  if (!user || !recordId) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50 px-6">
        <Text className="text-gray-600 text-center">Record not found</Text>
        <Button
          title="Back"
          onPress={() => router.back()}
          variant="secondary"
          className="mt-4"
        />
      </View>
    );
  }

  const title = isExpense ? "Edit expense" : "Edit receipt";
  const subtitle = isExpense
    ? "Update line items and amount. The total is recalculated from the lines below."
    : "Update line items. The total is recalculated from the lines below.";

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-gray-50"
    >
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-6 py-6">
          <Text className="text-3xl font-bold text-gray-900 mb-1">{title}</Text>
          <Text className="text-gray-600 text-sm mb-6">{subtitle}</Text>

          {isExpense && (
            <View className="bg-white rounded-xl p-4 mb-4 border border-gray-200">
              <Input
                label="Category (optional)"
                value={expenseCategory}
                onChangeText={setExpenseCategory}
                placeholder="e.g. Voice, Groceries"
              />
            </View>
          )}

          <View className="bg-white rounded-xl p-5 mb-6 border border-gray-200">
            <View className="flex-row items-center mb-4">
              <View className="bg-primary/10 p-2 rounded-lg mr-3">
                <FontAwesome name="plus-circle" size={20} color="#49A99E" />
              </View>
              <Text className="text-lg font-semibold text-gray-900">
                Add line
              </Text>
            </View>

            <Input
              label="Item name"
              value={itemName}
              onChangeText={(t) => {
                setItemName(t);
                if (errors.itemName) setErrors((e) => ({ ...e, itemName: undefined }));
              }}
              placeholder="e.g. Rice, Milk"
              error={errors.itemName}
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Input
                  label="Quantity"
                  value={quantity}
                  onChangeText={(t) => {
                    setQuantity(t);
                    if (errors.quantity) {
                      setErrors((e) => ({ ...e, quantity: undefined }));
                    }
                  }}
                  placeholder="1"
                  keyboardType="numeric"
                  error={errors.quantity}
                />
              </View>
              <View className="flex-1">
                <Input
                  label="Price (pkr)"
                  value={price}
                  onChangeText={(t) => {
                    setPrice(t);
                    if (errors.price) setErrors((e) => ({ ...e, price: undefined }));
                  }}
                  placeholder="0.00"
                  keyboardType="numeric"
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
              <Text className="text-white font-semibold ml-2">Add line</Text>
            </TouchableOpacity>
          </View>

          {items.length > 0 && (
            <View className="mb-6">
              <Text className="text-lg font-semibold text-gray-900 mb-3">
                Lines ({items.length})
              </Text>
              <View className="bg-white rounded-xl p-4 border border-gray-200">
                {items.map((item, index) => (
                  <View key={index} className="mb-2">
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
              title={saving ? "Saving…" : "Save changes"}
              onPress={handleSave}
              loading={saving}
              disabled={saving}
              className="mb-4"
            />
          )}

          <Button
            title="Cancel"
            onPress={() => router.back()}
            variant="secondary"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
