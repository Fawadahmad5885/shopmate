import Button from "@/src/components/Button";
import { primary } from "@/constants/Colors";
import { useAuth } from "@/src/hooks/useAuth";
import { buildReceiptExpenseNotePayload, buildSaleNotePayload } from "@/src/lib/financeRecords";
import { findInventoryRowForName } from "@/src/lib/inventoryName";
import { inventoryRefetchEvents } from "@/src/lib/inventoryRefetchEvents";
import { createFinanceRecord } from "@/src/services/recordsApi";
import {
  requestReceiptOcr,
  requestReceiptStructure,
} from "@/src/services/receiptAiApi";
import { completeSale } from "@/src/services/salesApi";
import { fetchInventory } from "@/src/services/inventoryApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type LineItem = { name: string; quantity: number; price: number };
type ScanReceipt = {
  id: string;
  date: string;
  time: string;
  items: LineItem[];
  total: number;
  ocrText: string;
  confidence: number;
  imageUri: string;
};

type UserMeta = { role?: string };

/** Which long step is running (two server calls: Tesseract, then Ollama). */
type ProcessStep = "ocr" | "llm";

export default function ScanScreen() {
  const { user, profileId, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [receiptData, setReceiptData] = useState<ScanReceipt | null>(null);
  const [receiptReady, setReceiptReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [processStep, setProcessStep] = useState<ProcessStep | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!processing) {
      setElapsedSec(0);
      return;
    }
    const t = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [processing]);

  const resetSession = useCallback(() => {
    setImageUri(null);
    setReceiptData(null);
    setReceiptReady(false);
    setReceiptSaved(false);
    setProcessing(false);
    setProcessStep(null);
  }, []);

  const confirmStartNew = () => {
    if (receiptSaved || !receiptData) {
      resetSession();
      return;
    }
    Alert.alert(
      isShopkeeper ? "Start a new receipt scan?" : "Start a new scan?",
      "This draft is not saved yet. You can save it first, or discard and start over.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Discard & start new", style: "destructive", onPress: resetSession },
      ]
    );
  };

  const buildReceipt = (
    uri: string,
    ocrText: string,
    items: LineItem[],
    total: number,
    confidence: number
  ): ScanReceipt => {
    const now = new Date();
    return {
      id: `SCAN-${Date.now()}`,
      date: now.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      time: now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      items,
      total,
      ocrText,
      confidence,
      imageUri: uri,
    };
  };

  const runScan = async (uri: string) => {
    setProcessing(true);
    setProcessStep("ocr");
    setReceiptReady(false);
    setReceiptData(null);
    setReceiptSaved(false);
    try {
      const { ocrText } = await requestReceiptOcr(uri);
      setProcessStep("llm");
      const structured = await requestReceiptStructure(ocrText);
      const receipt = buildReceipt(
        uri,
        ocrText,
        structured.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          price: i.price,
        })),
        structured.total,
        structured.confidence
      );
      setReceiptData(receipt);
      setReceiptReady(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to scan receipt";
      Alert.alert("Scan failed", message);
      console.error("Receipt scan error:", error);
    } finally {
      setProcessStep(null);
      setProcessing(false);
    }
  };

  const requestCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission", "Camera access is required to photograph receipts.");
      return false;
    }
    return true;
  };

  const handleTakePhoto = async () => {
    const ok = await requestCamera();
    if (!ok) return;
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.75,
      });
      if (!result.canceled && result.assets[0]) {
        const uri = result.assets[0].uri;
        setImageUri(uri);
        void runScan(uri);
      }
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to take photo");
    }
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.75,
      });
      if (!result.canceled && result.assets[0]) {
        const uri = result.assets[0].uri;
        setImageUri(uri);
        void runScan(uri);
      }
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to pick image");
    }
  };

  const handleShareWhatsApp = () => {
    if (!receiptData) return;
    const head = isShopkeeper ? "Sale (receipt scan)" : "Expense (receipt scan)";
    const message = `${head}\n\nDate: ${receiptData.date}\n\nItems:\n${receiptData.items
      .map((item) => `${item.name} x${item.quantity} — pkr ${item.price.toFixed(2)}`)
      .join("\n")}\n\nTotal: pkr ${receiptData.total.toFixed(2)}`;
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) return Linking.openURL(url);
        Alert.alert("Error", "WhatsApp is not installed on this device");
      })
      .catch(() => Alert.alert("Error", "Failed to open WhatsApp"));
  };

  const handleSaveReceipt = async () => {
    if (!receiptData) return;
    if (receiptSaved) return;
    if (!user) {
      Alert.alert("Error", "User not authenticated");
      return;
    }
    if (profileLoading) {
      Alert.alert("Please wait", "Loading your profile…");
      return;
    }
    if (!profileId) {
      Alert.alert("Profile missing", "Your profile is not set up yet.");
      return;
    }

    setSaving(true);
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session) {
        Alert.alert("Authentication", "Session expired. Please log in again.");
        router.replace("/(auth)/login");
        return;
      }

      const lineItems = receiptData.items.map((item) => ({
        item_name: item.name,
        quantity: item.quantity,
        price: item.price,
      }));
      const total = lineItems.reduce((sum, it) => sum + it.quantity * it.price, 0);
      const now = new Date().toISOString();

      if (isShopkeeper) {
        if (receiptData.items.length === 0) {
          Alert.alert("No items", "Nothing to save. Try a clearer photo.");
          return;
        }
        const inventory = await fetchInventory(session.access_token);
        const saleLines: {
          inventoryItemId: string;
          quantity: number;
          unitPrice: number;
        }[] = [];
        const notFound: string[] = [];
        const notEnough: string[] = [];

        for (const item of receiptData.items) {
          const row = findInventoryRowForName(inventory, item.name);
          if (!row) {
            notFound.push(item.name);
            continue;
          }
          const onHand = parseFloat(row.quantityOnHand) || 0;
          if (item.quantity > onHand) {
            notEnough.push(
              `${item.name} (selling ${item.quantity} ${row.unit}, have ${onHand})`
            );
            continue;
          }
          saleLines.push({
            inventoryItemId: row.id,
            quantity: item.quantity,
            unitPrice: item.price,
          });
        }

        const canStockSale =
          saleLines.length === receiptData.items.length &&
          notFound.length === 0 &&
          notEnough.length === 0;

        if (canStockSale) {
          await completeSale(session.access_token, saleLines, now, {
            source: "receipt_image",
          });
          inventoryRefetchEvents.emit();
          setReceiptSaved(true);
          Alert.alert("Saved", "Sale recorded from receipt scan.");
        } else {
          const details = [
            notFound.length
              ? `Not in stock: ${notFound.join(", ")}.`
              : "",
            notEnough.length ? `Not enough stock: ${notEnough.join("; ")}.` : "",
          ]
            .filter(Boolean)
            .join("\n\n");

          await new Promise<void>((resolve) => {
            Alert.alert(
              "Could not match to stock",
              details +
                "\n\nSave as money-only (no stock change) or fix Stock and scan again.",
              [
                { text: "Cancel", style: "cancel", onPress: () => resolve() },
                {
                  text: "Save without stock",
                  onPress: async () => {
                    try {
                      const noteJson = buildSaleNotePayload(lineItems);
                      await createFinanceRecord(session.access_token, {
                        recordType: "revenue",
                        amount: total,
                        category: "Sale",
                        note: noteJson,
                        source: "receipt_image",
                        happenedAt: now,
                      });
                      setReceiptSaved(true);
                      Alert.alert("Saved (no stock change)", "Revenue recorded; inventory unchanged.");
                    } catch (err) {
                      const m = err instanceof Error ? err.message : "Failed to save";
                      Alert.alert("Error", m);
                    }
                    resolve();
                  },
                },
              ]
            );
          });
        }
      } else {
        const noteJson = buildReceiptExpenseNotePayload(lineItems);
        await createFinanceRecord(session.access_token, {
          recordType: "expense",
          amount: total,
          category: "Receipt",
          note: noteJson,
          source: "receipt_image",
          happenedAt: now,
        });
        setReceiptSaved(true);
        Alert.alert("Saved", "Expense added from receipt scan.");
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to save";
      Alert.alert("Error", message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={["bottom"]}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-6 pt-2">
          <View className="bg-white rounded-xl p-5 mb-5 shadow-sm border border-gray-100">
            <Text className="text-gray-900 text-base font-semibold mb-2">
              {isShopkeeper ? "Scan a sale receipt" : "Scan a receipt"}
            </Text>
            <Text className="text-gray-600 text-sm leading-5">
              {isShopkeeper
                ? "We read the image on your server (OCR) and structure totals with the same local model as voice. Line names must match your Stock for inventory deduction."
                : "We read text from the image and fill line items. Photos are resized before upload. Ensure the API URL in app config points at your running dashboard."}
            </Text>
            <Text className="text-gray-500 text-xs mt-2 leading-5">
              The first scan on a new machine can take 1–3 minutes while the OCR engine
              downloads. Later scans are usually under a minute. Keep Ollama running for
              the structuring step.
            </Text>
          </View>

          <View className="flex-row gap-2 mb-4">
            <TouchableOpacity
              onPress={handleTakePhoto}
              disabled={processing}
              className="flex-1 bg-primary rounded-xl py-4 flex-row items-center justify-center"
            >
              <FontAwesome name="camera" size={20} color="white" />
              <Text className="text-white font-semibold ml-2">Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handlePickImage}
              disabled={processing}
              className="flex-1 bg-emerald-600 rounded-xl py-4 flex-row items-center justify-center"
            >
              <FontAwesome name="photo" size={20} color="white" />
              <Text className="text-white font-semibold ml-2">Gallery</Text>
            </TouchableOpacity>
          </View>

          {imageUri && (
            <View className="bg-white rounded-xl p-3 mb-4 border border-gray-100">
              <Image
                source={{ uri: imageUri }}
                className="w-full h-56 rounded-lg"
                resizeMode="contain"
              />
              {processing && (
                <View className="items-center py-3 gap-1">
                  <ActivityIndicator size="small" color="#49A99E" />
                  <Text className="text-primary font-semibold text-center">
                    {processStep === "ocr"
                      ? "Reading text from the receipt (OCR)…"
                      : processStep === "llm"
                        ? "Filling line items (local AI)…"
                        : "Preparing…"}
                  </Text>
                  <Text className="text-gray-500 text-xs text-center">
                    {elapsedSec > 0 ? `Elapsed: ${elapsedSec}s` : " "}
                  </Text>
                </View>
              )}
            </View>
          )}

          {receiptReady && receiptData && (
            <>
              <View className="bg-sky-50 border border-sky-200 rounded-xl p-4 mb-4">
                <View className="flex-row items-center">
                  <FontAwesome name="file-text-o" size={20} color="#0284C7" />
                  <Text className="text-sky-900 font-semibold ml-2">Parsed from image</Text>
                </View>
                <Text className="text-sky-800 text-sm mt-1">
                  Check amounts against your paper receipt. Low light or blur can cause OCR
                  errors.
                </Text>
                <Text className="text-sky-900 text-xs mt-2">
                  Confidence: {(receiptData.confidence * 100).toFixed(0)}%
                </Text>
              </View>

              <View className="bg-white rounded-xl p-5 mb-5 shadow-sm border border-gray-100">
                <Text className="text-lg font-bold text-gray-900 mb-4">
                  {isShopkeeper ? "Receipt preview" : "Expense preview"}
                </Text>
                <View className="border-t border-gray-100 pt-4">
                  <View className="mb-4 bg-gray-50 rounded-lg p-3 max-h-32">
                    <Text className="text-gray-500 text-xs mb-1">OCR text</Text>
                    <Text className="text-gray-700 text-xs" numberOfLines={8}>
                      {receiptData.ocrText}
                    </Text>
                  </View>
                  <View className="border-t border-gray-100 pt-4 mb-2">
                    <Text className="text-gray-900 font-semibold mb-3">Line items</Text>
                    {receiptData.items.map((item, index) => (
                      <View
                        key={index}
                        className="flex-row justify-between mb-2 pb-2 border-b border-gray-50"
                      >
                        <Text className="text-gray-700 flex-1 pr-2">
                          {item.name} <Text className="text-gray-500">×{item.quantity}</Text>
                        </Text>
                        <Text className="text-gray-900 font-semibold">
                          pkr {item.price.toFixed(2)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View className="flex-row justify-between items-center bg-gray-50 rounded-lg p-4 mt-2">
                    <Text className="text-lg font-bold text-gray-900">Total</Text>
                    <Text className="text-xl font-bold text-primary">
                      pkr {receiptData.total.toFixed(2)}
                    </Text>
                  </View>
                  {receiptSaved && (
                    <View className="mt-4 flex-row items-center justify-center bg-primary/10 py-2 rounded-lg">
                      <FontAwesome name="lock" size={14} color={primary} />
                      <Text className="text-primary font-semibold text-sm ml-2">Saved</Text>
                    </View>
                  )}
                </View>
              </View>
            </>
          )}

          {receiptReady && receiptData && (
            <TouchableOpacity
              onPress={() => {
                if (receiptSaved) resetSession();
                else confirmStartNew();
              }}
              className="bg-white border-2 border-primary rounded-xl py-4 px-4 flex-row items-center justify-center mb-4"
            >
              <FontAwesome name="refresh" size={18} color={primary} />
              <Text className="text-primary font-bold text-base ml-2">
                {receiptSaved
                  ? "New scan"
                  : isShopkeeper
                    ? "Discard & new scan"
                    : "Discard & new scan"}
              </Text>
            </TouchableOpacity>
          )}

          {receiptReady && receiptData && (
            <View className="gap-3 mb-4">
              <Button
                title={receiptSaved ? "Saved" : isShopkeeper ? "Save to records" : "Save expense"}
                onPress={handleSaveReceipt}
                loading={saving}
                disabled={receiptSaved}
                className="w-full"
              />
              <Button
                title="Share via WhatsApp"
                onPress={handleShareWhatsApp}
                variant="secondary"
                disabled={!receiptData}
              />
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/receipts")}
                className="py-3 items-center"
              >
                <Text className="text-primary font-semibold text-base">
                  {isShopkeeper ? "View all receipts" : "View all activity"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {!receiptReady && !processing && imageUri && (
            <TouchableOpacity
              onPress={() => void runScan(imageUri)}
              className="mb-4 py-3 items-center"
            >
              <Text className="text-primary font-semibold">Retry analysis</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
