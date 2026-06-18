import { primary } from "@/constants/Colors";
import { useAuth } from "@/src/hooks/useAuth";
import { inventoryRefetchEvents } from "@/src/lib/inventoryRefetchEvents";
import {
  fetchInventory,
  type InventoryItemResponse,
} from "@/src/services/inventoryApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type UserMeta = { role?: string };

function fmtUnit(u: string) {
  if (u === "l") return "L";
  if (u === "pcs") return "pcs";
  return u;
}

function formatQtyNumber(q: number): string {
  if (!Number.isFinite(q)) return "0";
  if (Math.abs(q - Math.round(q)) < 1e-6) {
    return q.toLocaleString("en-PK", { maximumFractionDigits: 0 });
  }
  return q.toLocaleString("en-PK", {
    maximumFractionDigits: 4,
    minimumFractionDigits: 0,
  });
}

function StockRow({ item }: { item: InventoryItemResponse }) {
  const q = parseFloat(item.quantityOnHand) || 0;
  const cost = parseFloat(item.averageUnitCost) || 0;
  const unit = fmtUnit(item.unit);

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: "/inventory/add", params: { id: item.id } })
      }
      className="mb-3 overflow-hidden"
      style={({ pressed }) => ({ opacity: pressed ? 0.96 : 1 })}
    >
      <View
        className="rounded-2xl bg-white border border-slate-200/90"
        style={{
          shadowColor: "#0f172a",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.07,
          shadowRadius: 10,
          elevation: 3,
        }}
      >
        <View className="flex-row">
          <View
            className="w-1.5"
            style={{ backgroundColor: primary, minHeight: 96 }}
          />
          <View className="flex-1 py-3.5 pl-3 pr-3.5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-row items-start flex-1 min-w-0">
                <View
                  className="w-12 h-12 rounded-2xl items-center justify-center mr-3"
                  style={{ backgroundColor: "rgba(7, 165, 215, 0.12)" }}
                >
                  <FontAwesome name="cubes" size={22} color={primary} />
                </View>
                <View className="flex-1 min-w-0 pr-1">
                  <Text
                    className="text-lg font-bold text-slate-900"
                    numberOfLines={2}
                    style={{ letterSpacing: -0.2 }}
                  >
                    {item.name}
                  </Text>
                  <View className="flex-row items-center flex-wrap gap-1.5 mt-1.5">
                    <View className="bg-slate-100 px-2.5 py-0.5 rounded-md">
                      <Text className="text-xs font-semibold text-slate-600 uppercase">
                        {unit}
                      </Text>
                    </View>
                    <Text className="text-xs text-slate-400">· in stock</Text>
                  </View>
                </View>
              </View>
              <View className="pt-0.5">
                <FontAwesome name="chevron-right" size={14} color="#94a3b8" />
              </View>
            </View>

            <View className="flex-row mt-3.5 pt-3 border-t border-slate-100">
              <View className="flex-1">
                <Text className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                  On hand
                </Text>
                <Text
                  className="text-2xl font-bold text-slate-900 mt-0.5"
                  numberOfLines={1}
                >
                  {formatQtyNumber(q)}
                  <Text className="text-base font-semibold text-slate-500">
                    {" "}
                    {unit}
                  </Text>
                </Text>
              </View>
              <View className="flex-1 pl-2 border-l border-slate-100">
                <Text className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                  Avg cost
                </Text>
                <View className="flex-row items-baseline flex-wrap gap-0.5 mt-0.5">
                  <Text className="text-sm font-bold text-slate-800">PKR</Text>
                  <Text className="text-xl font-bold text-slate-900" numberOfLines={1}>
                    {cost.toLocaleString("en-PK", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </Text>
                </View>
                <Text className="text-xs text-slate-500 mt-0.5">per {unit}</Text>
              </View>
            </View>

            <View className="mt-2.5 flex-row items-center justify-end">
              <View className="flex-row items-center bg-primary/10 px-2.5 py-1.5 rounded-lg">
                <FontAwesome name="plus-circle" size={12} color={primary} />
                <Text
                  className="text-xs font-semibold ml-1.5"
                  style={{ color: primary }}
                >
                  Add more stock
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function InventoryTab() {
  const { user, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [rows, setRows] = useState<InventoryItemResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const appStateRef = useRef<AppStateStatus | null>(AppState.currentState);

  const load = useCallback(async () => {
    if (!isShopkeeper || !user) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const list = await fetchInventory(session.access_token);
      setRows(list);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [isShopkeeper, user]);

  useFocusEffect(
    useCallback(() => {
      if (profileLoading) return;
      if (user && !isShopkeeper) {
        router.replace("/(tabs)/dashboard");
        return;
      }
      void load();
    }, [user, isShopkeeper, profileLoading, load])
  );

  useEffect(() => {
    if (!isShopkeeper) return;
    const off = inventoryRefetchEvents.subscribe(() => {
      void load();
    });
    return off;
  }, [isShopkeeper, load]);

  useEffect(() => {
    if (!isShopkeeper) return;
    const sub = AppState.addEventListener("change", (next) => {
      const prev = appStateRef.current;
      if (
        (prev === "background" || prev === "inactive") &&
        next === "active"
      ) {
        void load();
      }
      appStateRef.current = next;
    });
    return () => sub.remove();
  }, [isShopkeeper, load]);

  if (user && !isShopkeeper) {
    return null;
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      <View className="px-5 pt-1 pb-4 border-b border-slate-200/60 bg-slate-50">
        <View className="flex-row items-end justify-between gap-3">
          <View className="flex-1 min-w-0">
            <Text className="text-2xl font-bold text-slate-900">Stock</Text>
            <Text className="text-slate-500 text-sm mt-1 leading-5">
              Quantities and average cost per unit. Tap a card to restock.
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/inventory/add")}
            className="bg-primary rounded-2xl px-4 py-2.5 flex-row items-center shadow-sm active:opacity-90"
            style={{ shadowColor: primary, shadowOpacity: 0.25, shadowRadius: 8 }}
          >
            <FontAwesome name="plus" size={15} color="white" />
            <Text className="text-white font-bold text-sm ml-2">Add</Text>
          </Pressable>
        </View>
      </View>

      {loading && rows.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={primary} />
          <Text className="text-slate-500 text-sm mt-3">Loading stock…</Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-5 pt-4"
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
              colors={[primary]}
              tintColor={primary}
            />
          }
        >
          {rows.length === 0 ? (
            <View
              className="rounded-2xl p-8 border border-dashed border-slate-200 items-center"
              style={{ backgroundColor: "rgba(7, 165, 215, 0.04)" }}
            >
              <View
                className="w-16 h-16 rounded-full items-center justify-center mb-4"
                style={{ backgroundColor: "rgba(7, 165, 215, 0.12)" }}
              >
                <FontAwesome name="dropbox" size={32} color={primary} />
              </View>
              <Text className="text-slate-800 font-bold text-center text-base">
                No products yet
              </Text>
              <Text className="text-slate-500 text-center text-sm mt-2 leading-5 px-2">
                Add items like rice, eggs, or oil with the quantity you bought
                and total paid—we track average cost for profit on Home.
              </Text>
            </View>
          ) : (
            rows.map((r) => <StockRow key={r.id} item={r} />)
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
