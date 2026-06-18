import { primary } from "@/constants/Colors";
import { useAuth } from "@/src/hooks/useAuth";
import {
  amountToNumber,
  financeRowToReceipt,
} from "@/src/lib/financeRecords";
import { deleteFinanceRecord } from "@/src/lib/financeRecordMutations";
import { supabase } from "@/src/services/supabase";
import { Receipt } from "@/src/types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type UserMeta = { role?: string };

/** Accent for expense cards (replaces previous rose/red everywhere except delete). */
const EXPENSE_ACCENT = "#07a5d7";

type TransactionCardProps = {
  variant: "sale" | "expense";
  title: string;
  amountDisplay: string;
  dateText: string;
  isToday: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  metaLine?: string;
};

function TransactionCard({
  variant,
  title,
  amountDisplay,
  dateText,
  isToday,
  onOpen,
  onEdit,
  onDelete,
  metaLine,
}: TransactionCardProps) {
  const todayBg =
    variant === "expense" ? "bg-[#07a5d7]/12" : "bg-primary/10";
  const todayText =
    variant === "expense" ? "text-[#07a5d7]" : "text-primary";
  const accentColor = variant === "expense" ? EXPENSE_ACCENT : primary;

  return (
    <View
      className="mb-3 flex-row rounded-2xl overflow-hidden border border-gray-200/90 bg-white"
      style={{
        shadowColor: "#0f172a",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
      }}
    >
      <View className="w-1" style={{ backgroundColor: accentColor }} />
      <View className="flex-1">
      <Pressable
        onPress={onOpen}
        className="active:bg-slate-50/90"
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
      >
        <View className="p-4">
          <View className="flex-row justify-between items-start gap-2">
            <View className="flex-row items-center flex-1 gap-2.5 min-w-0">
              <View
                className={
                  variant === "expense"
                    ? "w-9 h-9 rounded-full bg-gray-100 items-center justify-center"
                    : "w-9 h-9 rounded-full bg-primary/10 items-center justify-center"
                }
              >
                <FontAwesome
                  name={variant === "expense" ? "microphone" : "shopping-bag"}
                  size={16}
                  color={variant === "expense" ? EXPENSE_ACCENT : primary}
                />
              </View>
              <View className="flex-1 min-w-0">
                <Text
                  className="text-base font-semibold text-gray-900"
                  numberOfLines={1}
                >
                  {title}
                </Text>
                {!!metaLine && (
                  <Text className="text-xs text-gray-400 mt-0.5" numberOfLines={1}>
                    {metaLine}
                  </Text>
                )}
              </View>
            </View>
            {isToday && (
              <View className={`${todayBg} px-2.5 py-1 rounded-full`}>
                <Text className={`${todayText} text-xs font-bold`}>Today</Text>
              </View>
            )}
          </View>

          <Text className="text-3xl font-bold text-gray-900 tracking-tight mt-3">
            {amountDisplay}
          </Text>
          <Text className="text-sm text-gray-500 mt-2">{dateText}</Text>
        </View>
      </Pressable>

      <View className="flex-row border-t border-gray-100 bg-slate-50/90 px-1 py-1.5">
        <Pressable
          onPress={onEdit}
          className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-2 active:bg-[#07a5d7]/10"
          hitSlop={4}
        >
          <FontAwesome name="pencil" size={15} color={EXPENSE_ACCENT} />
          <Text
            className="font-semibold text-sm"
            style={{ color: EXPENSE_ACCENT }}
          >
            Edit
          </Text>
        </Pressable>
        <View className="w-px my-1.5 bg-gray-200" />
        <Pressable
          onPress={onDelete}
          className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-2 active:bg-red-50"
          hitSlop={4}
        >
          <FontAwesome name="trash" size={15} color="#dc2626" />
          <Text className="text-red-600 font-semibold text-sm">Delete</Text>
        </Pressable>
      </View>
      </View>
    </View>
  );
}

type ExpenseRow = {
  id: string;
  user_id: string;
  amount: unknown;
  created_at: string;
  category: string;
};

export default function ReceiptsScreen() {
  const { user, profileId, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReceipts = useCallback(async () => {
    if (!profileId) {
      setReceipts([]);
      setExpenses([]);
      setError(null);
      return;
    }

    setError(null);
    try {
      if (isShopkeeper) {
        const { data, error: supaError } = await supabase
          .from("finance_records")
          .select("id, user_id, amount, created_at")
          .eq("user_id", profileId)
          .eq("record_type", "revenue")
          .eq("category", "Sale")
          .order("created_at", { ascending: false });

        if (supaError) throw supaError;
        setReceipts((data || []).map(financeRowToReceipt));
        setExpenses([]);
      } else {
        const { data, error: supaError } = await supabase
          .from("finance_records")
          .select("id, user_id, amount, created_at, category")
          .eq("user_id", profileId)
          .eq("record_type", "expense")
          .order("created_at", { ascending: false });

        if (supaError) throw supaError;
        setExpenses((data || []) as ExpenseRow[]);
        setReceipts([]);
      }
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to load records";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [profileId, isShopkeeper]);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (profileLoading) return;
      if (!profileId) {
        setLoading(false);
        return;
      }
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          await fetchReceipts();
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [user, profileId, profileLoading, fetchReceipts])
  );

  const onRefresh = useCallback(() => {
    if (!profileId) return;
    setRefreshing(true);
    void fetchReceipts().finally(() => setRefreshing(false));
  }, [profileId, fetchReceipts]);

  const confirmDelete = useCallback(
    (recordId: string, label: string) => {
      if (!profileId) return;
      Alert.alert("Delete", `Delete ${label}? This cannot be undone.`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteFinanceRecord(recordId, profileId);
              void fetchReceipts();
            } catch (e: unknown) {
              const message =
                e instanceof Error ? e.message : "Could not delete";
              Alert.alert("Error", message);
            }
          },
        },
      ]);
    },
    [profileId, fetchReceipts]
  );

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const isToday = (dateString: string) => {
    const d = new Date(dateString);
    const now = new Date();
    return (
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  };

  const listEmpty = isShopkeeper
    ? receipts.length === 0
    : expenses.length === 0;

  if (loading && listEmpty && !error) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator size="large" color={primary} />
        <Text className="text-gray-500 text-sm mt-4">
          {isShopkeeper ? "Loading receipts…" : "Loading activity…"}
        </Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center px-8">
          <FontAwesome name="lock" size={40} color="#9ca3af" />
          <Text className="text-gray-800 font-semibold text-lg mt-4 text-center">
            Sign in to see receipts
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!profileLoading && !profileId) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center px-8">
          <FontAwesome name="user-times" size={40} color="#9ca3af" />
          <Text className="text-gray-800 font-semibold text-lg mt-4 text-center">
            Profile not ready
          </Text>
          <Text className="text-gray-500 text-center mt-2 text-sm">
            We could not load your shop profile. Check your connection and try
            again.
          </Text>
          <Pressable
            onPress={() => router.push("/(tabs)/dashboard")}
            className="mt-6 bg-primary px-6 py-3 rounded-xl"
          >
            <Text className="text-white font-semibold">Go to home</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={["bottom"]}>
      {error && (
        <View className="mx-6 mt-4 bg-red-50 border border-red-200 rounded-xl p-4">
          <Text className="text-red-800 text-sm font-medium">Couldn’t load</Text>
          <Text className="text-red-700 text-sm mt-1">{error}</Text>
          <Pressable
            onPress={() => {
              setLoading(true);
              void fetchReceipts();
            }}
            className="mt-3 self-start"
          >
            <Text className="text-primary font-semibold">Retry</Text>
          </Pressable>
        </View>
      )}

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 32,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[primary]}
            tintColor={primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {!error && (
          <View className="px-6 pt-2 pb-1">
            <Text className="text-gray-500 text-sm">
              {isShopkeeper
                ? receipts.length === 0
                  ? "Sales you save appear here"
                  : `${receipts.length} sale${
                      receipts.length === 1 ? "" : "s"
                    }`
                : expenses.length === 0
                  ? "Expenses you add appear here"
                  : `${expenses.length} expense${
                      expenses.length === 1 ? "" : "s"
                    }`}
            </Text>
          </View>
        )}

        {listEmpty && !error && (
          <View className="flex-1 items-center justify-center px-8 min-h-[420px]">
            <View className="w-20 h-20 rounded-full bg-primary/10 items-center justify-center mb-4">
              <FontAwesome
                name={isShopkeeper ? "inbox" : "list-alt"}
                size={36}
                color={primary}
              />
            </View>
            <Text className="text-gray-900 text-xl font-bold text-center">
              {isShopkeeper ? "No receipts yet" : "No expenses yet"}
            </Text>
            <Text className="text-gray-500 text-center mt-2 text-sm leading-5 max-w-sm">
              {isShopkeeper
                ? "Create a sale from the Home tab, use voice entry, or add a manual receipt. Everything will show up here."
                : "Log spending with your voice from the Home tab. Only expenses are stored for personal accounts."}
            </Text>
            <View className="w-full max-w-sm gap-3 mt-8">
              {isShopkeeper && (
                <Pressable
                  onPress={() => router.push("/receipt/create")}
                  className="bg-primary py-3.5 rounded-xl items-center"
                >
                  <Text className="text-white font-bold text-base">
                    Create receipt
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => router.push("/voice")}
                className="bg-white border-2 border-primary py-3.5 rounded-xl items-center"
              >
                <Text className="text-primary font-bold text-base">
                  {isShopkeeper ? "Voice entry" : "Log expense (voice)"}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {isShopkeeper && receipts.length > 0 && (
          <View className="px-4 pt-2">
            {receipts.map((receipt) => (
              <TransactionCard
                key={receipt.id}
                variant="sale"
                title="Sale"
                amountDisplay={`pkr ${receipt.total_amount.toFixed(2)}`}
                dateText={formatDate(receipt.created_at)}
                isToday={isToday(receipt.created_at)}
                metaLine={`#${receipt.id.slice(0, 8).toUpperCase()}`}
                onOpen={() =>
                  router.push(`/receipt/preview?id=${receipt.id}`)
                }
                onEdit={() => router.push(`/receipt/edit?id=${receipt.id}`)}
                onDelete={() => confirmDelete(receipt.id, "this sale")}
              />
            ))}
          </View>
        )}

        {!isShopkeeper && expenses.length > 0 && (
          <View className="px-4 pt-2">
            {expenses.map((ex) => {
              const total = amountToNumber(ex.amount);
              const label =
                ex.category === "Voice" ? "Voice entry" : ex.category;
              return (
                <TransactionCard
                  key={ex.id}
                  variant="expense"
                  title={label}
                  amountDisplay={`− pkr ${total.toFixed(2)}`}
                  dateText={formatDate(ex.created_at)}
                  isToday={isToday(ex.created_at)}
                  onOpen={() => router.push(`/receipt/preview?id=${ex.id}`)}
                  onEdit={() => router.push(`/receipt/edit?id=${ex.id}`)}
                  onDelete={() => confirmDelete(ex.id, "this expense")}
                />
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
