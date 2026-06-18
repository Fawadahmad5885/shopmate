import { useAuth } from "@/src/hooks/useAuth";
import {
  financeRowToReceiptWithItems,
  parseSaleNote,
} from "@/src/lib/financeRecords";
import {
  aggregateLineItems,
  gradientForKey,
  iconColorFromKey,
  indexFromKey,
  softIconBackgroundFromKey,
  type AggregatedLineItem,
} from "@/src/lib/aggregateLineItems";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BarChart, LineChart } from "react-native-chart-kit";

const screenWidth = Dimensions.get("window").width;

type PeriodType = "daily" | "monthly" | "yearly";

function getPeriodStartDate(period: PeriodType, now = new Date()): Date {
  switch (period) {
    case "daily":
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    case "monthly":
      return new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
    case "yearly":
      return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  }
}

/** FontAwesome 4 names — used with @expo/vector-icons/FontAwesome */
const ITEM_ROW_ICONS = [
  "shopping-basket",
  "laptop",
  "scissors",
  "cutlery",
  "tag",
  "coffee",
  "leaf",
  "star",
] as const;

type ItemBreakdownProps = {
  title: string;
  items: AggregatedLineItem[];
  loading: boolean;
  emptyText: string;
  quantityVerb: "sold" | "bought";
};

function ItemBreakdownCard({
  title,
  items,
  loading,
  emptyText,
  quantityVerb,
}: ItemBreakdownProps) {
  const total = items.reduce((s, r) => s + r.totalAmount, 0);
  return (
    <View
      className="bg-white rounded-2xl p-4 mb-6 border border-gray-100"
      style={{
        shadowColor: "#0f172a",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
      }}
    >
      <Text className="text-gray-900 font-semibold text-lg mb-4">{title}</Text>
      {loading ? (
        <View className="py-8 items-center">
          <ActivityIndicator size="small" color="#49A99E" />
        </View>
      ) : items.length === 0 ? (
        <Text className="text-gray-500 text-sm leading-5">{emptyText}</Text>
      ) : (
        items.map((row) => {
          const [g0, g1] = gradientForKey(row.key);
          const pct = total > 0 ? (row.totalAmount / total) * 100 : 0;
          const iconName =
            ITEM_ROW_ICONS[indexFromKey(row.key, ITEM_ROW_ICONS.length)];
          return (
            <View key={row.key} className="mb-5 last:mb-0">
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row items-center flex-1 min-w-0 pr-2">
                  <View
                    className="w-10 h-10 rounded-full items-center justify-center mr-3"
                    style={{
                      backgroundColor: softIconBackgroundFromKey(row.key),
                    }}
                  >
                    <FontAwesome
                      name={iconName}
                      size={16}
                      color={iconColorFromKey(row.key)}
                    />
                  </View>
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-gray-900 font-medium"
                      numberOfLines={1}
                    >
                      {row.displayName}
                    </Text>
                    <Text className="text-gray-500 text-xs mt-0.5">
                      {row.totalQty.toLocaleString("en-IN")} {quantityVerb}
                    </Text>
                  </View>
                </View>
                <Text className="text-gray-900 font-semibold shrink-0">
                  pkr{" "}
                  {row.totalAmount.toLocaleString("en-IN", {
                    maximumFractionDigits: 0,
                  })}
                </Text>
              </View>
              {/* <View className="h-2.5 bg-gray-100 rounded-full overflow-hidden w-full">
                <View style={{ width: `${Math.min(pct, 100)}%` }} className="h-full overflow-hidden rounded-full">
                  <LinearGradient
                    colors={[g0, g1]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={{ minHeight: 10, height: "100%" }}
                  />
                </View>
              </View> */}
            </View>
          );
        })
      )}
    </View>
  );
}

// Shopkeeper Analytics Component
function ShopkeeperAnalytics() {
  const { profileId, profileLoading } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodType>("daily");
  const [saleLineItems, setSaleLineItems] = useState<AggregatedLineItem[]>([]);
  const [saleItemsLoading, setSaleItemsLoading] = useState(true);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsData, setMetricsData] = useState({
    totalSales: 0,
    revenue: 0,
    totalExpenses: 0,
    profit: 0,
  });

  useEffect(() => {
    if (profileLoading) return;
    if (!profileId) {
      setMetricsData({
        totalSales: 0,
        revenue: 0,
        totalExpenses: 0,
        profit: 0,
      });
      setMetricsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setMetricsLoading(true);
      try {
        const startDate = getPeriodStartDate(selectedPeriod);
        const { data, error } = await supabase
          .from("finance_records")
          .select("amount, record_type, category, cogs_amount")
          .eq("user_id", profileId)
          .gte("created_at", startDate.toISOString());

        if (error) throw error;

        const toNum = (value: unknown) => {
          if (typeof value === "number") return value;
          if (typeof value === "string") return parseFloat(value) || 0;
          return 0;
        };

        const rows = data || [];
        const revenue = rows
          .filter((row) => row.record_type === "revenue")
          .reduce((sum, row) => sum + toNum(row.amount), 0);
        const totalExpenses = rows
          .filter((row) => row.record_type === "expense")
          .reduce((sum, row) => sum + toNum(row.amount), 0);

        const salesRows = rows.filter(
          (row) => row.record_type === "revenue" && row.category === "Sale"
        );
        const totalSales = salesRows.reduce(
          (sum, row) => sum + toNum(row.amount),
          0
        );
        const salesCogs = salesRows.reduce(
          (sum, row) => sum + toNum((row as { cogs_amount?: unknown }).cogs_amount),
          0
        );

        if (!cancelled) {
          setMetricsData({
            totalSales,
            revenue,
            totalExpenses,
            profit: totalSales - salesCogs - totalExpenses,
          });
        }
      } catch (e) {
        console.error("Error loading analytics metrics:", e);
        if (!cancelled) {
          setMetricsData({
            totalSales: 0,
            revenue: 0,
            totalExpenses: 0,
            profit: 0,
          });
        }
      } finally {
        if (!cancelled) setMetricsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, profileLoading, selectedPeriod]);

  useEffect(() => {
    if (profileLoading) return;
    if (!profileId) {
      setSaleLineItems([]);
      setSaleItemsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setSaleItemsLoading(true);
      try {
        const startDate = getPeriodStartDate(selectedPeriod);
        const { data, error } = await supabase
          .from("finance_records")
          .select("note")
          .eq("user_id", profileId)
          .eq("record_type", "revenue")
          .eq("category", "Sale")
          .gte("created_at", startDate.toISOString());
        if (error) throw error;
        const lines: {
          item_name: string;
          quantity: number;
          price: number;
        }[] = [];
        for (const row of data || []) {
          const p = parseSaleNote(row.note);
          if (!p?.items) continue;
          for (const it of p.items) {
            lines.push({
              item_name: it.item_name,
              quantity: it.quantity,
              price: it.price,
            });
          }
        }
        if (!cancelled) setSaleLineItems(aggregateLineItems(lines));
      } catch (e) {
        console.error("Error loading sale line items:", e);
        if (!cancelled) setSaleLineItems([]);
      } finally {
        if (!cancelled) setSaleItemsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, profileLoading, selectedPeriod]);

  const getDataForPeriod = (period: PeriodType) => {
    switch (period) {
      case "daily":
        return {
          chartData: {
            labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            datasets: [
              {
                data: [1200, 1900, 3000, 2500, 2200, 3000, 1250],
              },
            ],
          },
        };
      case "monthly":
        return {
          chartData: {
            labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
            datasets: [
              {
                data: [90000, 95000, 100000, 90000],
              },
            ],
          },
        };
      case "yearly":
        return {
          chartData: {
            labels: [
              "Jan",
              "Feb",
              "Mar",
              "Apr",
              "May",
              "Jun",
              "Jul",
              "Aug",
              "Sep",
              "Oct",
              "Nov",
              "Dec",
            ],
            datasets: [
              {
                data: [
                  350000, 380000, 400000, 370000, 390000, 410000, 380000,
                  400000, 420000, 390000, 410000, 400000,
                ],
              },
            ],
          },
        };
    }
  };

  const data = {
    ...metricsData,
    ...getDataForPeriod(selectedPeriod),
  };
  const formatMetricAmount = (value: number) =>
    `pkr ${value.toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })}`;

  return (
    <ScrollView className="flex-1 bg-gray-50">
      <View className="px-5 py-8">
        <Text className="text-2xl font-bold text-gray-900 mb-1">Reports</Text>
        <Text className="text-gray-500 text-sm mb-6">
          Sales summary and which products sell most
        </Text>

        {/* Period Selection Buttons */}
        <View className="flex-row gap-3 mb-6">
          <TouchableOpacity
            onPress={() => setSelectedPeriod("daily")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "daily"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "daily" ? "text-white" : "text-gray-700"
                }`}
            >
              Daily
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedPeriod("monthly")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "monthly"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "monthly" ? "text-white" : "text-gray-700"
                }`}
            >
              Monthly
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedPeriod("yearly")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "yearly"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "yearly" ? "text-white" : "text-gray-700"
                }`}
            >
              Yearly
            </Text>
          </TouchableOpacity>
        </View>

        {/* Cards */}
        <View className="space-y-4 mb-6">
          {/* Revenue */}
          <View
            className="bg-white rounded-2xl border border-green-100 overflow-hidden"
            style={{
              shadowColor: "#0f172a",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.08,
              shadowRadius: 12,
              elevation: 3,
            }}
          >
            <View className="h-1 bg-green-500" />
            <View className="p-5">
              <View className="flex-row items-start justify-between mb-3">
                <View>
                  <Text className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Revenue
                  </Text>
                  <Text className="text-green-700 text-xs mt-1">Income gained</Text>
                </View>
                <View className="w-10 h-10 rounded-xl items-center justify-center bg-green-50">
                  <FontAwesome name="arrow-up" size={16} color="#16a34a" />
                </View>
              </View>
              <Text className="text-3xl font-bold text-green-600">
                {metricsLoading ? "Loading..." : formatMetricAmount(data.revenue)}
              </Text>
            </View>
          </View>

          {/* Profit */}
          <View
            className="bg-white rounded-2xl border border-primary/20 overflow-hidden"
            style={{
              shadowColor: "#0f172a",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.08,
              shadowRadius: 12,
              elevation: 3,
            }}
          >
            <View className="h-1 bg-primary" />
            <View className="p-5">
              <View className="flex-row items-start justify-between mb-3">
                <View>
                  <Text className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Profit
                  </Text>
                  <Text className="text-primary text-xs mt-1">Net earnings</Text>
                </View>
                <View className="w-10 h-10 rounded-xl items-center justify-center bg-primary/10">
                  <FontAwesome name="trophy" size={16} color="#49A99E" />
                </View>
              </View>
              <Text className="text-3xl font-bold text-primary">
                {metricsLoading ? "Loading..." : formatMetricAmount(data.profit)}
              </Text>
            </View>
          </View>
        </View>

        {/* Sale Trend Graph */}
        <View className="bg-white rounded-lg p-4 shadow-sm">
          <Text className="text-gray-900 font-semibold text-lg mb-4">
            Sale Trend
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={true}
            contentContainerStyle={{ paddingRight: 20 }}
            style={{ marginHorizontal: -4 }}
          >
            <BarChart
              data={data.chartData}
              width={
                selectedPeriod === "yearly"
                  ? Math.max(screenWidth - 40, data.chartData.labels.length * 60)
                  : selectedPeriod === "monthly"
                    ? Math.max(screenWidth - 40, data.chartData.labels.length * 90)
                    : screenWidth - 80
              }
              height={300}
              yAxisLabel="pkr "
              yAxisSuffix=""
              fromZero
              chartConfig={{
                backgroundColor: "#ffffff",
                backgroundGradientFrom: "#ffffff",
                backgroundGradientTo: "#ffffff",
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(73, 169, 158, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(107, 114, 128, ${opacity})`,
                fillShadowGradient: "#49A99E",
                fillShadowGradientOpacity: 0.8,
                barPercentage: selectedPeriod === "yearly" ? 0.5 : selectedPeriod === "monthly" ? 0.65 : 0.75,
                propsForBackgroundLines: {
                  strokeWidth: 1,
                  stroke: "#E5E7EB",
                  strokeDasharray: "0",
                },
                propsForLabels: {
                  fontSize: selectedPeriod === "yearly" ? 11 : 13,
                  fontWeight: "500",
                },
              }}
              style={{
                marginVertical: 8,
                borderRadius: 16,
                paddingRight: selectedPeriod === "yearly" ? 10 : 0,
              }}
              showValuesOnTopOfBars={selectedPeriod !== "yearly"}
              withInnerLines={true}
              withVerticalLabels={true}
              withHorizontalLabels={true}
              segments={4}
            />
          </ScrollView>
        </View>

        <ItemBreakdownCard
          title="Items sold (by value)"
          items={saleLineItems}
          loading={profileLoading || saleItemsLoading}
          emptyText="No sale line items in this range. In‑person sales with item lines will show here."
          quantityVerb="sold"
        />
      </View>
    </ScrollView>
  );
}

// User Analytics Component
function UserAnalytics() {
  const { user, profileId, profileLoading } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodType>("monthly");
  const [loading, setLoading] = useState(true);
  const [spendingData, setSpendingData] = useState({
    totalSpent: 0,
    receiptCount: 0,
    averageSpent: 0,
  });
  const [lineItemBreakdown, setLineItemBreakdown] = useState<
    AggregatedLineItem[]
  >([]);

  useEffect(() => {
    if (user && profileId && !profileLoading) {
      fetchSpendingData();
    } else if (user && !profileLoading && !profileId) {
      setLoading(false);
    }
  }, [user, profileId, profileLoading, selectedPeriod]);

  const fetchSpendingData = async () => {
    if (!profileId) return;
    setLoading(true);

    try {
      const startDate = getPeriodStartDate(selectedPeriod);

      const { data, error } = await supabase
        .from("finance_records")
        .select("amount, created_at, note")
        .eq("user_id", profileId)
        .eq("record_type", "expense")
        .gte("created_at", startDate.toISOString())
        .order("created_at", { ascending: true });

      if (error) throw error;

      const totalSpent =
        data?.reduce((sum, r) => {
          const a =
            typeof r.amount === "string" ? parseFloat(r.amount) : Number(r.amount);
          return sum + (Number.isFinite(a) ? a : 0);
        }, 0) || 0;
      const receiptCount = data?.length || 0;
      const averageSpent = receiptCount > 0 ? totalSpent / receiptCount : 0;

      const allLines: {
        item_name: string;
        quantity: number;
        price: number;
      }[] = [];
      for (const rec of data || []) {
        const withItems = financeRowToReceiptWithItems({
          id: "r",
          user_id: profileId,
          amount: rec.amount,
          created_at: rec.created_at,
          note: (rec as { note: string | null }).note ?? null,
        });
        for (const it of withItems.items) {
          allLines.push({
            item_name: it.item_name,
            quantity: it.quantity,
            price: it.price,
          });
        }
      }
      setLineItemBreakdown(aggregateLineItems(allLines));

      setSpendingData({
        totalSpent,
        receiptCount,
        averageSpent,
      });
    } catch (error) {
      console.error("Error fetching spending data:", error);
      setLineItemBreakdown([]);
    } finally {
      setLoading(false);
    }
  };

  const getChartData = (period: PeriodType) => {
    switch (period) {
      case "daily":
        return {
          labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
          datasets: [
            {
              data: [450, 320, 680, 0, 890, 1200, 550],
              color: (opacity = 1) => `rgba(73, 169, 158, ${opacity})`,
              strokeWidth: 2,
            },
          ],
        };
      case "monthly":
        return {
          labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
          datasets: [
            {
              data: [2500, 3200, 2800, 4100],
              color: (opacity = 1) => `rgba(73, 169, 158, ${opacity})`,
              strokeWidth: 2,
            },
          ],
        };
      case "yearly":
        return {
          labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
          datasets: [
            {
              data: [8500, 7200, 9100, 6800, 10200, 8900, 7500, 11000, 9500, 8200, 12500, 10800],
              color: (opacity = 1) => `rgba(73, 169, 158, ${opacity})`,
              strokeWidth: 2,
            },
          ],
        };
    }
  };

  const chartData = getChartData(selectedPeriod);

  const getPeriodLabel = () => {
    switch (selectedPeriod) {
      case "daily": return "Last 7 Days";
      case "monthly": return "This Month";
      case "yearly": return "This Year";
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <ActivityIndicator size="large" color="#49A99E" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-gray-50">
      <View className="px-5 py-8">
        <Text className="text-2xl font-bold text-gray-900 mb-1">Spending Insights</Text>
        <Text className="text-gray-500 text-sm mb-6">
          Track spending and see which items you buy most
        </Text>

        {/* Period Selection Buttons */}
        <View className="flex-row gap-3 mb-6">
          <TouchableOpacity
            onPress={() => setSelectedPeriod("daily")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "daily"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "daily" ? "text-white" : "text-gray-700"
                }`}
            >
              Weekly
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedPeriod("monthly")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "monthly"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "monthly" ? "text-white" : "text-gray-700"
                }`}
            >
              Monthly
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedPeriod("yearly")}
            className={`flex-1 py-3 rounded-lg items-center ${selectedPeriod === "yearly"
              ? "bg-primary"
              : "bg-white border border-gray-300"
              }`}
          >
            <Text
              className={`font-semibold ${selectedPeriod === "yearly" ? "text-white" : "text-gray-700"
                }`}
            >
              Yearly
            </Text>
          </TouchableOpacity>
        </View>

        {/* Summary Cards */}
        <View className="flex-row gap-3 mb-6">
          {/* Total Spent */}
          <View className="flex-1 bg-white rounded-xl p-4 shadow-sm">
            <View className="w-10 h-10 rounded-full bg-red-100 items-center justify-center mb-3">
              <FontAwesome name="credit-card" size={18} color="#EF4444" />
            </View>
            <Text className="text-gray-500 text-xs mb-1">Total Spent</Text>
            <Text className="text-xl font-bold text-gray-900">
              pkr {spendingData.totalSpent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
            </Text>
          </View>

          {/* Receipts Count */}
          <View className="flex-1 bg-white rounded-xl p-4 shadow-sm">
            <View className="w-10 h-10 rounded-full bg-blue-100 items-center justify-center mb-3">
              <FontAwesome name="file-text-o" size={18} color="#3B82F6" />
            </View>
            <Text className="text-gray-500 text-xs mb-1">Purchases</Text>
            <Text className="text-xl font-bold text-gray-900">
              {spendingData.receiptCount}
            </Text>
          </View>

          {/* Average Spent */}
          <View className="flex-1 bg-white rounded-xl p-4 shadow-sm">
            <View className="w-10 h-10 rounded-full bg-green-100 items-center justify-center mb-3">
              <FontAwesome name="calculator" size={18} color="#10B981" />
            </View>
            <Text className="text-gray-500 text-xs mb-1">Avg/Purchase</Text>
            <Text className="text-xl font-bold text-gray-900">
              pkr {spendingData.averageSpent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
            </Text>
          </View>
        </View>

        {/* Spending Trend Chart */}
        <View className="bg-white rounded-xl p-4 shadow-sm mb-6">
          <Text className="text-gray-900 font-semibold text-lg mb-1">
            Spending Trend
          </Text>
          <Text className="text-gray-500 text-sm mb-4">{getPeriodLabel()}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingRight: 20 }}
          >
            <LineChart
              data={chartData}
              width={
                selectedPeriod === "yearly"
                  ? Math.max(screenWidth - 60, chartData.labels.length * 50)
                  : screenWidth - 60
              }
              height={200}
              yAxisLabel="pkr "
              yAxisSuffix=""
              chartConfig={{
                backgroundColor: "#ffffff",
                backgroundGradientFrom: "#ffffff",
                backgroundGradientTo: "#ffffff",
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(73, 169, 158, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(107, 114, 128, ${opacity})`,
                propsForBackgroundLines: {
                  strokeWidth: 1,
                  stroke: "#E5E7EB",
                  strokeDasharray: "0",
                },
                propsForDots: {
                  r: "5",
                  strokeWidth: "2",
                  stroke: "#49A99E",
                },
                propsForLabels: {
                  fontSize: selectedPeriod === "yearly" ? 10 : 12,
                },
              }}
              bezier
              style={{
                marginVertical: 8,
                borderRadius: 16,
              }}
              withInnerLines={true}
              withVerticalLabels={true}
              withHorizontalLabels={true}
              segments={4}
            />
          </ScrollView>
        </View>

        <ItemBreakdownCard
          title="Items (by purchase value)"
          items={lineItemBreakdown}
          loading={loading}
          emptyText="No line items in this period. Record voice or manual receipts with item lines to see a breakdown here."
          quantityVerb="bought"
        />

        {/* Budget Tips */}
        <View className="bg-gradient-to-r from-primary to-green-500 rounded-xl p-5 shadow-sm">
          <View className="flex-row items-start">
            <View className="w-10 h-10 rounded-full bg-white/20 items-center justify-center mr-4">
              <FontAwesome name="lightbulb-o" size={20} color="#ffffff" />
            </View>
            <View className="flex-1">
              <Text className="text-white font-semibold text-lg mb-1">Savings Tip</Text>
              <Text className="text-white/90 text-sm leading-5">
                You spent 15% more on groceries this month. Consider meal planning to reduce food expenses!
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

// Main Component - Routes based on user role
export default function ReportsScreen() {
  const { user } = useAuth();
  const userRole = user?.user_metadata?.role || "USER";

  if (userRole === "SHOPKEEPER") {
    return <ShopkeeperAnalytics />;
  }

  return <UserAnalytics />;
}
