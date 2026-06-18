import AssignToCustomerModal from "@/src/components/AssignToCustomerModal";
import Button from "@/src/components/Button";
import ReceiptItem from "@/src/components/ReceiptItem";
import { financeRowToReceiptWithItems } from "@/src/lib/financeRecords";
import { deleteFinanceRecord } from "@/src/lib/financeRecordMutations";
import { useAuth } from "@/src/hooks/useAuth";
import { supabase } from "@/src/services/supabase";
import { ReceiptWithItems } from "@/src/types";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import FontAwesome from "@expo/vector-icons/FontAwesome";

type UserMeta = { role?: string };

export default function ReceiptPreviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profileId, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [receipt, setReceipt] = useState<ReceiptWithItems | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [isExpense, setIsExpense] = useState(false);
  const [isSale, setIsSale] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState<string | null>(null);
  const [assignedCustomerName, setAssignedCustomerName] = useState<string | null>(
    null
  );
  const [showAssignCustomer, setShowAssignCustomer] = useState(false);

  useEffect(() => {
    if (id && profileId && !profileLoading) {
      fetchReceipt();
    } else if (id && !profileLoading && !profileId) {
      setLoading(false);
    }
  }, [id, profileId, profileLoading]);

  const fetchReceipt = async () => {
    if (!id || !profileId) return;

    try {
      const { data: row, error: rowError } = await supabase
        .from("finance_records")
        .select(
          "id, user_id, amount, created_at, note, record_type, category, customer_id"
        )
        .eq("id", id)
        .eq("user_id", profileId)
        .maybeSingle();

      if (rowError) throw rowError;
      if (!row) {
        setReceipt(null);
        return;
      }

      const sale =
        row.record_type === "revenue" &&
        (typeof row.category === "string" ? row.category === "Sale" : false);
      setIsExpense(row.record_type === "expense");
      setIsSale(sale);
      setExpenseCategory(
        typeof row.category === "string" ? row.category : null
      );
      setReceipt(financeRowToReceiptWithItems(row));

      const customerId =
        row && "customer_id" in row && typeof row.customer_id === "string"
          ? row.customer_id
          : null;
      if (customerId) {
        const { data: cust } = await supabase
          .from("shop_customers")
          .select("name")
          .eq("id", customerId)
          .maybeSingle();
        setAssignedCustomerName(
          cust && typeof cust.name === "string" ? cust.name : "Customer"
        );
      } else {
        setAssignedCustomerName(null);
      }
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to fetch receipt");
      router.back();
    } finally {
      setLoading(false);
    }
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

  const handleEdit = () => {
    if (!receipt?.id) return;
    router.push(`/receipt/edit?id=${receipt.id}`);
  };

  const handleDelete = () => {
    if (!receipt || !profileId) return;
    const label = isExpense ? "this expense" : "this receipt";
    Alert.alert(
      "Delete",
      `Are you sure you want to delete ${label}? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteFinanceRecord(receipt.id, profileId);
              router.replace("/(tabs)/receipts");
            } catch (e: unknown) {
              const message =
                e instanceof Error ? e.message : "Could not delete";
              Alert.alert("Error", message);
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const handleShareWhatsApp = () => {
    if (!receipt) return;

    const date = formatDate(receipt.created_at);
    const header = isExpense ? `📋 *Expense details*` : `📋 *Receipt details*`;
    let message = `${header}\n\n`;
    message += `Date: ${date}\n`;
    if (isExpense && expenseCategory) {
      message += `Category: ${expenseCategory}\n`;
    }
    message += `Receipt ID: #${receipt.id.slice(0, 8).toUpperCase()}\n\n`;
    message += `*Items:*\n`;

    if (receipt.items && receipt.items.length > 0) {
      receipt.items.forEach((item) => {
        const total = item.quantity * item.price;
        message += `• ${item.item_name}\n`;
        message += `  Qty: ${item.quantity} × pkr ${item.price.toFixed(
          2
        )} = pkr ${total.toFixed(2)}\n`;
      });
    } else {
      message += `No items listed\n`;
    }

    message += `\n*Total Amount: pkr ${receipt.total_amount.toFixed(2)}*\n\n`;
    message += `Generated by Shopmate`;

    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        } else {
          Alert.alert(
            "WhatsApp Not Installed",
            "Please install WhatsApp to share this receipt."
          );
        }
      })
      .catch((err) => {
        Alert.alert("Error", "Failed to open WhatsApp");
        console.error(err);
      });
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator size="large" color="#49A99E" />
      </View>
    );
  }

  if (!receipt) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <Text className="text-gray-500 text-lg">Record not found</Text>
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-gray-50">
      <View className="px-6 py-6">
        <View className="bg-white rounded-lg p-6 mb-6 shadow-sm border border-gray-200">
          <View className="flex-row justify-between items-start mb-4">
            <View className="flex-1">
              <Text className="text-2xl font-bold text-gray-900 mb-1">
                {isExpense
                  ? expenseCategory === "Voice"
                    ? "Voice expense"
                    : "Expense"
                  : "Receipt"}
              </Text>
              <Text className="text-gray-600 text-sm mb-2">
                {formatDate(receipt.created_at)}
              </Text>
              <View className="bg-primary/10 px-3 py-1 rounded-full self-start mt-2">
                <Text className="text-primary font-semibold text-xs">
                  #{receipt.id.slice(0, 8).toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          <View className="border-t border-gray-200 pt-4 mt-4">
            <Text className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">
              {isExpense ? "Line items" : "Items"}
            </Text>
            {receipt.items && receipt.items.length > 0 ? (
              receipt.items.map((item, index) => (
                <View key={index} className="mb-3">
                  <ReceiptItem item={item} />
                </View>
              ))
            ) : (
              <Text className="text-gray-500 text-sm py-4">
                {isExpense
                  ? "No line items stored for this expense"
                  : "No items in this receipt"}
              </Text>
            )}
          </View>

          <View className="border-t border-gray-200 pt-4 mt-4">
            <View className="flex-row justify-between items-center bg-gray-50 p-4 rounded-lg">
              <Text className="text-xl font-semibold text-gray-900">
                {isExpense ? "Total spent:" : "Total Amount:"}
              </Text>
              <Text className="text-2xl font-bold text-primary">
                pkr {receipt.total_amount.toFixed(2)}
              </Text>
            </View>
          </View>
        </View>

        <View className="flex-row gap-3 mb-3">
          <TouchableOpacity
            onPress={handleEdit}
            className="flex-1 bg-white border-2 border-primary rounded-lg p-3 flex-row items-center justify-center"
            activeOpacity={0.8}
          >
            <FontAwesome name="pencil" size={18} color="#49A99E" />
            <Text className="text-primary font-semibold ml-2">Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleDelete}
            disabled={deleting}
            className="flex-1 bg-red-50 border-2 border-red-200 rounded-lg p-3 flex-row items-center justify-center"
            activeOpacity={0.8}
          >
            <FontAwesome name="trash" size={18} color="#dc2626" />
            <Text className="text-red-600 font-semibold ml-2">
              {deleting ? "…" : "Delete"}
            </Text>
          </TouchableOpacity>
        </View>

        {isShopkeeper && isSale && (
          <View className="mb-4">
            {assignedCustomerName ? (
              <View className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-3">
                <Text className="text-emerald-800 font-semibold">
                  On account: {assignedCustomerName}
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setShowAssignCustomer(true)}
                className="bg-amber-50 border-2 border-amber-200 rounded-lg p-4 flex-row items-center justify-center mb-3"
                activeOpacity={0.8}
              >
                <FontAwesome name="user-plus" size={20} color="#D97706" />
                <Text className="text-amber-900 font-semibold text-base ml-2">
                  Add to customer account
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <TouchableOpacity
          onPress={handleShareWhatsApp}
          className="bg-[#25D366] rounded-lg p-4 flex-row items-center justify-center mb-4 shadow-sm"
          activeOpacity={0.8}
        >
          <FontAwesome name="whatsapp" size={24} color="white" />
          <Text className="text-white font-semibold text-lg ml-3">
            Share via WhatsApp
          </Text>
        </TouchableOpacity>

        {isShopkeeper && isSale && receipt && (
          <AssignToCustomerModal
            visible={showAssignCustomer}
            saleRecordId={receipt.id}
            saleAmount={receipt.total_amount}
            onClose={() => setShowAssignCustomer(false)}
            onAssigned={(name) => {
              setAssignedCustomerName(name);
              Alert.alert("Added", `Sale added to ${name}'s account.`);
            }}
          />
        )}

        <Button
          title={isExpense ? "Back" : "Back to Receipts"}
          onPress={() => router.back()}
          variant="secondary"
        />
      </View>
    </ScrollView>
  );
}
