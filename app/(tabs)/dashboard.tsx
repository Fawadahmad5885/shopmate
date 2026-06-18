import { useAuth } from "@/src/hooks/useAuth";
import { supabase } from "@/src/services/supabase";
import { Receipt } from "@/src/types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFocusEffect } from "@react-navigation/native";
import { router, useNavigation } from "expo-router";
import React, { useCallback, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { financeRowToReceipt } from "@/src/lib/financeRecords";
import { fetchMonthlyBudgetPkr } from "@/src/lib/monthlyBudgetStorage";

type ActivityRow = {
  id: string;
  amount: number;
  record_type: string;
  category: string;
  created_at: string;
};

type UserMeta = {
  role?: string;
  name?: string;
  shop_name?: string;
};

function startOfLocalMonth(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameLocalCalendarDay(iso: string, day: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === day.getFullYear() &&
    d.getMonth() === day.getMonth() &&
    d.getDate() === day.getDate()
  );
}

function amountFromRow(amount: unknown): number {
  if (typeof amount === "number") return amount;
  return parseFloat(String(amount)) || 0;
}

export default function DashboardScreen() {
  const { user, profileId, profileLoading } = useAuth();
  const navigation = useNavigation();
  const meta = (user?.user_metadata || {}) as UserMeta;
  const isShopkeeper = meta.role === "SHOPKEEPER";
  const fullName = meta.name?.trim() || user?.email?.split("@")[0] || "there";
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const businessName = meta.shop_name?.trim() || "My business";
  const shortId = user?.id?.slice(0, 4).toUpperCase() || "—";

  const [statsLoading, setStatsLoading] = useState(true);
  const [monthIn, setMonthIn] = useState(0);
  const [monthOut, setMonthOut] = useState(0);
  /** Shopkeeper: inventory-based P&L (this month) */
  const [monthSalesRev, setMonthSalesRev] = useState(0);
  const [monthCogs, setMonthCogs] = useState(0);
  const [monthOpex, setMonthOpex] = useState(0);
  const [todaySales, setTodaySales] = useState(0);
  const [todayPersonalSpend, setTodayPersonalSpend] = useState(0);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [recentReceipts, setRecentReceipts] = useState<Receipt[]>([]);
  /** Personal: optional monthly cap from `profiles.monthly_budget_pkr` */
  const [monthlyBudgetPkr, setMonthlyBudgetPkr] = useState<number | null>(null);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  const loadDashboard = useCallback(async () => {
    if (!profileId) {
      setStatsLoading(false);
      return;
    }

    setStatsLoading(true);
    const monthStart = startOfLocalMonth();
    const now = new Date();

    try {
      if (!isShopkeeper && profileId) {
        const cap = await fetchMonthlyBudgetPkr(profileId, user);
        setMonthlyBudgetPkr(cap);
      } else {
        setMonthlyBudgetPkr(null);
      }

      const { data: monthRows, error: monthErr } = await supabase
        .from("finance_records")
        .select("id, amount, created_at, record_type, category, cogs_amount")
        .eq("user_id", profileId)
        .gte("created_at", monthStart.toISOString());

      if (monthErr) throw monthErr;
      const rows = monthRows || [];

      const cogsFromRow = (cogs: unknown) => {
        if (cogs == null) return 0;
        if (typeof cogs === "number") return cogs;
        return parseFloat(String(cogs)) || 0;
      };

      const outTotal = rows
        .filter((r) => r.record_type === "expense")
        .reduce((s, r) => s + amountFromRow(r.amount), 0);
      setMonthOut(outTotal);
      if (isShopkeeper) {
        setMonthOpex(outTotal);
        const salesRows = rows.filter(
          (r) => r.record_type === "revenue" && r.category === "Sale"
        );
        const salesRev = salesRows.reduce(
          (s, r) => s + amountFromRow(r.amount),
          0
        );
        const cogs = salesRows.reduce(
          (s, r) => s + cogsFromRow((r as { cogs_amount?: unknown }).cogs_amount),
          0
        );
        setMonthSalesRev(salesRev);
        setMonthCogs(cogs);
        const inAllRev = rows
          .filter((r) => r.record_type === "revenue")
          .reduce((s, r) => s + amountFromRow(r.amount), 0);
        setMonthIn(inAllRev);
      } else {
        setMonthCogs(0);
        setMonthSalesRev(0);
        setMonthOpex(0);
        setMonthIn(0);
      }

      const todayRows = rows.filter((r) => isSameLocalCalendarDay(r.created_at, now));
      if (isShopkeeper) {
        const todayRev = todayRows
          .filter((r) => r.record_type === "revenue" && r.category === "Sale")
          .reduce((s, r) => s + amountFromRow(r.amount), 0);
        setTodaySales(todayRev);
        setTodayPersonalSpend(0);
      } else {
        setTodaySales(0);
        const todayOut = todayRows
          .filter((r) => r.record_type === "expense")
          .reduce((s, r) => s + amountFromRow(r.amount), 0);
        setTodayPersonalSpend(todayOut);
      }

      let recentQuery = supabase
        .from("finance_records")
        .select("id, amount, created_at, record_type, category")
        .eq("user_id", profileId);
      if (!isShopkeeper) {
        recentQuery = recentQuery.eq("record_type", "expense");
      }
      const { data: recentRows, error: recErr } = await recentQuery
        .order("created_at", { ascending: false })
        .limit(isShopkeeper ? 5 : 8);

      if (recErr) throw recErr;
      setActivities(
        (recentRows || []).map((r) => ({
          id: r.id,
          amount:
            typeof r.amount === "number"
              ? r.amount
              : parseFloat(String(r.amount)) || 0,
          record_type: r.record_type,
          category: r.category || "Other",
          created_at: r.created_at,
        }))
      );

      if (isShopkeeper) {
        const { data: salesOnly, error: sErr } = await supabase
          .from("finance_records")
          .select("id, user_id, amount, created_at, source, cogs_amount")
          .eq("user_id", profileId)
          .eq("record_type", "revenue")
          .eq("category", "Sale")
          .order("created_at", { ascending: false })
          .limit(3);
        if (sErr) throw sErr;
        setRecentReceipts((salesOnly || []).map((row) => financeRowToReceipt(row)));
      } else {
        setRecentReceipts([]);
      }
    } catch (e) {
      console.error("Dashboard load error:", e);
    } finally {
      setStatsLoading(false);
    }
  }, [profileId, isShopkeeper, user]);

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      if (!user || profileLoading || !profileId) return;
      void loadDashboard();
    }, [user, profileId, profileLoading, loadDashboard])
  );

  const formatPkr = (n: number) =>
    `PKR ${n.toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const receiptDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
    if (receiptDate.getTime() === today.getTime()) {
      return `Today · ${date.toLocaleTimeString("en-PK", {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }
    if (receiptDate.getTime() === today.getTime() - 86400000) {
      return `Yesterday · ${date.toLocaleTimeString("en-PK", {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }
    return date.toLocaleString("en-PK", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getReceiptNumber = (id: string) => `#${id.slice(-4)}`;

  const monthNet = monthIn - monthOut;
  const monthGross = monthSalesRev - monthCogs;
  const monthNetForShop = monthGross - monthOpex;

  const budgetAccent = "#07a5d7";
  const hasBudget =
    !isShopkeeper &&
    monthlyBudgetPkr != null &&
    Number.isFinite(monthlyBudgetPkr) &&
    monthlyBudgetPkr > 0;
  const remainingBudget = hasBudget
    ? Math.round((monthlyBudgetPkr! - monthOut) * 100) / 100
    : null;
  const overBudget = hasBudget && remainingBudget !== null && remainingBudget < 0;

  const personalActivityTitle = (category: string) => {
    if (category === "Voice") return "Voice entry";
    if (category === "Receipt") return "Receipt scan";
    if (category === "Sale") return "Spending";
    return category;
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {isShopkeeper ? (
          <View className="px-5 pt-2 pb-6">
            <View className="flex-row items-center justify-between mb-5">
              <View className="flex-row items-center flex-1 pr-2">
                <View className="w-12 h-12 rounded-2xl bg-primary/15 items-center justify-center">
                  <FontAwesome name="building" size={22} color="#49A99E" />
                </View>
                <View className="ml-3 flex-1">
                  <Text className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                    Store ID {shortId}
                  </Text>
                  <Text
                    className="text-lg font-semibold text-slate-900"
                    numberOfLines={1}
                  >
                    {businessName}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/profile")}
                className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center shadow-sm"
                accessibilityLabel="Profile"
              >
                <FontAwesome name="cog" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text className="text-2xl font-bold text-slate-900">
              {getGreeting()},
            </Text>
            <Text className="text-2xl font-bold text-primary mt-0.5" numberOfLines={1}>
              {businessName}
            </Text>
            <Text className="text-slate-500 mt-1.5 text-base">
              Sales, costs, and receipts in one place
            </Text>
          </View>
        ) : (
          <View className="px-5 pt-2 pb-6">
            <View className="flex-row items-center justify-between mb-5">
              <View className="flex-row items-center flex-1 pr-2">
                <View className="w-12 h-12 rounded-full bg-primary/20 items-center justify-center">
                  <Text className="text-lg font-bold text-primary">
                    {firstName.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View className="ml-3">
                  <Text className="text-xs font-medium text-slate-500">
                    Shopmate
                  </Text>
                  <Text
                    className="text-lg font-semibold text-slate-900"
                    numberOfLines={1}
                  >
                    {firstName}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/profile")}
                className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center shadow-sm"
                accessibilityLabel="Profile"
              >
                <FontAwesome name="cog" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text className="text-2xl font-bold text-slate-900">
              {getGreeting()}, {firstName}
            </Text>
            <Text className="text-slate-600 mt-2 text-base leading-6">
              Your home for tracking spending. Add expenses with voice or by
              scanning a receipt—sales and income are for business accounts only.
            </Text>
          </View>
        )}

        <View className="px-5">
          {statsLoading ? (
            <View className="py-8 items-center justify-center">
              <ActivityIndicator size="small" color="#49A99E" />
              <Text className="text-slate-500 text-sm mt-2">Loading…</Text>
            </View>
          ) : isShopkeeper ? (
            <View className="gap-3 mb-2">
              <View className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-slate-500 text-sm mb-1">Today&apos;s sales</Text>
                    <Text className="text-2xl font-bold text-slate-900">
                      {formatPkr(todaySales)}
                    </Text>
                    <Text className="text-xs text-slate-400 mt-1">Sale lines recorded today</Text>
                  </View>
                  <View className="w-12 h-12 rounded-xl bg-blue-50 items-center justify-center">
                    <FontAwesome name="money" size={22} color="#3B82F6" />
                  </View>
                </View>
              </View>

              <View className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
                <View className="flex-row items-center justify-between mb-3">
                  <Text className="text-slate-700 font-semibold">This month (P&amp;L)</Text>
                  <View className="w-10 h-10 rounded-lg bg-slate-100 items-center justify-center">
                    <FontAwesome name="line-chart" size={18} color="#64748B" />
                  </View>
                </View>
                <View className="border-t border-slate-100 pt-3 gap-2.5">
                  <View className="flex-row justify-between">
                    <Text className="text-slate-500 text-sm">Sales (from stock)</Text>
                    <Text className="text-slate-900 font-semibold text-sm">
                      {formatPkr(monthSalesRev)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-slate-500 text-sm">Cost of goods sold</Text>
                    <Text className="text-slate-900 font-semibold text-sm">
                      {formatPkr(monthCogs)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-slate-600 text-sm">Gross profit</Text>
                    <Text
                      className={`font-bold text-sm ${
                        monthGross >= 0 ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {formatPkr(monthGross)}
                    </Text>
                  </View>
                  <View className="border-t border-slate-100 pt-2.5 flex-row justify-between">
                    <Text className="text-slate-500 text-sm">Other expenses</Text>
                    <Text className="text-slate-900 font-semibold text-sm">
                      {formatPkr(monthOpex)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between items-center pt-1">
                    <Text className="text-slate-800 font-bold">Net profit</Text>
                    <View className="flex-row items-center gap-2">
                      <Text
                        className={`text-lg font-bold ${
                          monthNetForShop >= 0 ? "text-primary" : "text-amber-600"
                        }`}
                      >
                        {formatPkr(Math.abs(monthNetForShop))}
                      </Text>
                      <View
                        className={`px-2.5 py-1 rounded-md ${
                          monthNetForShop >= 0 ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      >
                        <Text className="text-white text-xs font-semibold">
                          {monthNetForShop >= 0 ? "Profit" : "Loss"}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
                <Text className="text-xs text-slate-400 mt-3 leading-4">
                  COGS uses average cost from your stock. Add products under Stock first, then
                  record sales in Receipts.
                </Text>
              </View>
            </View>
          ) : (
            <View className="gap-3 mb-2">
              {hasBudget && remainingBudget !== null && (
                <View
                  className="rounded-2xl p-5 border shadow-sm"
                  style={{
                    backgroundColor: overBudget
                      ? "rgba(220, 38, 38, 0.06)"
                      : "rgba(7, 165, 215, 0.08)",
                    borderColor: overBudget ? "rgba(220, 38, 38, 0.25)" : "rgba(7, 165, 215, 0.25)",
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1 pr-2">
                      <Text
                        className="text-sm mb-1 font-medium"
                        style={{ color: overBudget ? "#b91c1c" : budgetAccent }}
                      >
                        {overBudget ? "Over monthly budget" : "Remaining this month"}
                      </Text>
                      <Text
                        className="text-2xl font-bold"
                        style={{ color: overBudget ? "#b91c1c" : budgetAccent }}
                      >
                        {overBudget
                          ? formatPkr(Math.abs(remainingBudget))
                          : formatPkr(remainingBudget)}
                      </Text>
                      <Text className="text-xs text-slate-600 mt-1.5 leading-4">
                        Budget {formatPkr(monthlyBudgetPkr!)} · Spent {formatPkr(monthOut)} this
                        month
                      </Text>
                    </View>
                    <View
                      className="w-12 h-12 rounded-xl items-center justify-center"
                      style={{
                        backgroundColor: overBudget ? "rgba(220, 38, 38, 0.12)" : "rgba(7, 165, 215, 0.15)",
                      }}
                    >
                      <FontAwesome
                        name={overBudget ? "exclamation-triangle" : "pie-chart"}
                        size={20}
                        color={overBudget ? "#dc2626" : budgetAccent}
                      />
                    </View>
                  </View>
                </View>
              )}

              {!hasBudget && !statsLoading && (
                <TouchableOpacity
                  onPress={() => router.push("/(tabs)/profile")}
                  className="bg-white rounded-2xl p-4 border border-dashed border-slate-200 flex-row items-center"
                  activeOpacity={0.7}
                >
                  <View
                    className="w-10 h-10 rounded-full items-center justify-center mr-3"
                    style={{ backgroundColor: "rgba(7, 165, 215, 0.12)" }}
                  >
                    <FontAwesome name="plus-circle" size={18} color={budgetAccent} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-slate-900 font-semibold text-sm">
                      Set a monthly budget
                    </Text>
                    <Text className="text-slate-500 text-xs mt-0.5">
                      Track what&apos;s left after your expenses
                    </Text>
                  </View>
                  <FontAwesome name="chevron-right" size={24} color="#94a3b8" />
                </TouchableOpacity>
              )}

              <View className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-slate-500 text-sm mb-1">Spending this month</Text>
                    <Text className="text-2xl font-bold text-slate-900">
                      {formatPkr(monthOut)}
                    </Text>
                    <Text className="text-xs text-slate-400 mt-1">
                      Expenses you recorded in Shopmate
                    </Text>
                  </View>
                  <View className="w-12 h-12 rounded-xl bg-rose-50 items-center justify-center">
                    <FontAwesome name="credit-card" size={24} color="#E11D48" />
                  </View>
                </View>
              </View>
              <View className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-slate-500 text-sm mb-1">Spent today</Text>
                    <Text className="text-2xl font-bold text-slate-900">
                      {formatPkr(todayPersonalSpend)}
                    </Text>
                    <Text className="text-xs text-slate-400 mt-1">
                      Personal expenses for today
                    </Text>
                  </View>
                  <View className="w-12 h-12 rounded-xl bg-amber-50 items-center justify-center">
                    <FontAwesome name="clock-o" size={24} color="#D97706" />
                  </View>
                </View>
              </View>
            </View>
          )}

          <View className="mt-2 mb-5">
            <Text className="text-lg font-bold text-slate-900 mb-3">
              {isShopkeeper ? "Quick actions" : "Quick capture"}
            </Text>
            {isShopkeeper ? (
              <View className="gap-2">
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => router.push("/voice")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-emerald-50 items-center justify-center mb-2">
                      <FontAwesome name="microphone" size={20} color="#059669" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Voice</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/inventory")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-teal-50 items-center justify-center mb-2">
                      <FontAwesome name="cubes" size={20} color="#0D9488" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Stock</Text>
                  </TouchableOpacity>
                </View>
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => router.push("/scan")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-blue-50 items-center justify-center mb-2">
                      <FontAwesome name="camera" size={20} color="#2563EB" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Scan</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push("/customers")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-amber-50 items-center justify-center mb-2">
                      <FontAwesome name="users" size={20} color="#D97706" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Customers</Text>
                  </TouchableOpacity>
                </View>
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/analytics")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-violet-50 items-center justify-center mb-2">
                      <FontAwesome name="bar-chart" size={20} color="#7C3AED" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Reports</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/receipts")}
                    className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[100px] justify-center shadow-sm"
                  >
                    <View className="w-10 h-10 rounded-full bg-slate-100 items-center justify-center mb-2">
                      <FontAwesome name="file-text-o" size={20} color="#64748B" />
                    </View>
                    <Text className="text-slate-800 font-semibold text-center text-sm">Receipts</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => router.push("/voice")}
                  className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[112px] justify-center shadow-sm"
                >
                  <View className="w-10 h-10 rounded-full bg-emerald-50 items-center justify-center mb-2">
                    <FontAwesome name="microphone" size={20} color="#059669" />
                  </View>
                  <Text className="text-slate-800 font-semibold text-center text-sm">Log expense</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push("/scan")}
                  className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[112px] justify-center shadow-sm"
                >
                  <View className="w-10 h-10 rounded-full bg-blue-50 items-center justify-center mb-2">
                    <FontAwesome name="camera" size={20} color="#2563EB" />
                  </View>
                  <Text className="text-slate-800 font-semibold text-center text-sm">Scan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push("/(tabs)/analytics")}
                  className="flex-1 bg-white rounded-2xl p-4 items-center border border-slate-100 min-h-[112px] justify-center shadow-sm"
                >
                  <View className="w-10 h-10 rounded-full bg-violet-50 items-center justify-center mb-2">
                    <FontAwesome name="bar-chart" size={20} color="#7C3AED" />
                  </View>
                  <Text className="text-slate-800 font-semibold text-center text-sm">Insights</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <View>
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-lg font-bold text-slate-900">
                {isShopkeeper ? "Recent sales" : "Recent expenses"}
              </Text>
              <TouchableOpacity onPress={() => router.push("/(tabs)/receipts")}>
                <Text className="text-primary font-semibold text-sm">View all</Text>
              </TouchableOpacity>
            </View>

            {isShopkeeper && recentReceipts.length === 0 && (
              <View className="bg-white rounded-2xl p-6 border border-slate-100 items-center">
                <FontAwesome name="inbox" size={28} color="#CBD5E1" />
                <Text className="text-slate-500 text-center mt-2">
                  No sales yet. Add stock in Stock, then create a sale in Receipts.
                </Text>
              </View>
            )}

            {!isShopkeeper && activities.length === 0 && (
              <View className="bg-white rounded-2xl p-6 border border-slate-100 items-center">
                <FontAwesome name="leaf" size={28} color="#CBD5E1" />
                <Text className="text-slate-500 text-center mt-2">
                  No expenses yet. Use &quot;Log expense&quot; (voice) or
                  &quot;Scan&quot; to add a receipt.
                </Text>
              </View>
            )}

            {isShopkeeper
              ? recentReceipts.map((receipt) => (
                  <TouchableOpacity
                    key={receipt.id}
                    onPress={() =>
                      router.push(`/receipt/preview?id=${receipt.id}`)
                    }
                    className="bg-white rounded-2xl p-4 mb-2 flex-row items-center border border-slate-100 shadow-sm"
                  >
                    <View className="w-12 h-12 rounded-xl bg-blue-50 items-center justify-center mr-3">
                      <FontAwesome
                        name="shopping-bag"
                        size={20}
                        color="#3B82F6"
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="text-base font-semibold text-slate-900">
                        Sale {getReceiptNumber(receipt.id)}
                      </Text>
                      <Text className="text-sm text-slate-500 mt-0.5">
                        {formatDate(receipt.created_at)}
                        {receipt.source === "voice"
                          ? " · Voice"
                          : receipt.source === "manual"
                            ? " · Receipt"
                            : ""}
                        {receipt.cogsAmount != null && receipt.cogsAmount > 0
                          ? ` · COGS ${formatPkr(receipt.cogsAmount)}`
                          : ""}
                      </Text>
                    </View>
                    <Text className="text-base font-semibold text-slate-900">
                      {formatPkr(receipt.total_amount)}
                    </Text>
                  </TouchableOpacity>
                ))
              : activities.map((row) => (
                  <TouchableOpacity
                    key={row.id}
                    onPress={() => router.push(`/receipt/preview?id=${row.id}`)}
                    className="bg-white rounded-2xl p-4 mb-2 flex-row items-center border border-slate-100 shadow-sm"
                  >
                    <View className="w-12 h-12 rounded-xl bg-rose-50 items-center justify-center mr-3">
                      <FontAwesome
                        name="arrow-down"
                        size={18}
                        color="#E11D48"
                      />
                    </View>
                    <View className="flex-1">
                      <Text
                        className="text-base font-semibold text-slate-900"
                        numberOfLines={1}
                      >
                        {personalActivityTitle(row.category)}
                      </Text>
                      <Text className="text-sm text-slate-500 mt-0.5">
                        Expense · {formatDate(row.created_at)}
                      </Text>
                    </View>
                    <Text className="text-base font-semibold text-slate-900">
                      −{formatPkr(row.amount)}
                    </Text>
                  </TouchableOpacity>
                ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
