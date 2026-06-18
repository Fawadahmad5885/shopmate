import {
  fetchCustomerDetail,
  type CustomerSaleResponse,
  type ShopCustomerResponse,
} from "@/src/services/customersApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function formatPkr(n: number) {
  return `PKR ${n.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [customer, setCustomer] = useState<ShopCustomerResponse | null>(null);
  const [sales, setSales] = useState<CustomerSaleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const data = await fetchCustomerDetail(session.access_token, id);
      setCustomer(data.customer);
      setSales(data.sales);
    } catch (e) {
      console.error("customer detail", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator color="#49A99E" />
      </View>
    );
  }

  if (!customer) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <Text className="text-slate-500">Customer not found</Text>
      </View>
    );
  }

  const balance = parseFloat(customer.accountBalance) || 0;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["bottom"]}>
      <ScrollView
        className="flex-1 px-5 pt-2"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        <View className="bg-white rounded-2xl p-5 border border-slate-100 mb-4">
          <View className="flex-row items-center mb-4">
            <View className="w-14 h-14 rounded-full bg-primary/15 items-center justify-center mr-3">
              <Text className="text-primary font-bold text-2xl">
                {customer.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-xl font-bold text-slate-900">{customer.name}</Text>
              {customer.phone ? (
                <Text className="text-slate-500 text-sm">{customer.phone}</Text>
              ) : null}
              {customer.email ? (
                <Text className="text-slate-500 text-sm">{customer.email}</Text>
              ) : null}
            </View>
          </View>
          <View className="bg-slate-50 rounded-xl p-4">
            <Text className="text-slate-500 text-sm">On-account balance</Text>
            <Text className="text-2xl font-bold text-primary mt-1">
              {formatPkr(balance)}
            </Text>
            <Text className="text-xs text-slate-400 mt-2">
              Increases when you assign sales to this customer from a receipt.
            </Text>
          </View>
          {customer.notes ? (
            <Text className="text-slate-600 text-sm mt-4">{customer.notes}</Text>
          ) : null}
        </View>

        <Text className="text-lg font-bold text-slate-900 mb-3">Sales on account</Text>
        {sales.length === 0 ? (
          <View className="bg-white rounded-2xl p-6 border border-slate-100 items-center">
            <Text className="text-slate-500 text-center">
              No sales linked yet. Open a receipt and use &quot;Add to customer&quot;.
            </Text>
          </View>
        ) : (
          sales.map((s) => {
            const amt = parseFloat(s.amount) || 0;
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => router.push(`/receipt/preview?id=${s.id}`)}
                className="bg-white rounded-2xl p-4 mb-2 flex-row items-center border border-slate-100"
              >
                <View className="w-10 h-10 rounded-xl bg-blue-50 items-center justify-center mr-3">
                  <FontAwesome name="shopping-bag" size={18} color="#3B82F6" />
                </View>
                <View className="flex-1">
                  <Text className="font-semibold text-slate-900">{formatPkr(amt)}</Text>
                  <Text className="text-xs text-slate-500 mt-0.5">
                    {formatDate(s.happenedAt)}
                    {s.source === "voice" ? " · Voice" : s.source === "manual" ? " · Manual" : ""}
                  </Text>
                </View>
                <FontAwesome name="chevron-right" size={12} color="#94a3b8" />
              </TouchableOpacity>
            );
          })
        )}
        <View className="h-10" />
      </ScrollView>
    </SafeAreaView>
  );
}
