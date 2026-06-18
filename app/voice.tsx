import Button from "@/src/components/Button";
import { primary } from "@/constants/Colors";
import { useAuth } from "@/src/hooks/useAuth";
import {
  buildSaleNotePayload,
  buildVoiceExpenseNotePayload,
} from "@/src/lib/financeRecords";
import { createFinanceRecord } from "@/src/services/recordsApi";
import { completeSale } from "@/src/services/salesApi";
import { fetchInventory } from "@/src/services/inventoryApi";
import { supabase } from "@/src/services/supabase";
import { findInventoryRowForName } from "@/src/lib/inventoryName";
import { inventoryRefetchEvents } from "@/src/lib/inventoryRefetchEvents";
import {
  structureVoiceTranscript,
  transcribeVoiceAudio,
} from "@/src/services/voiceAiApi";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Audio } from "expo-av";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type VoiceReceiptItem = { name: string; quantity: number; price: number };
type VoiceReceipt = {
  id: string;
  date: string;
  time: string;
  items: VoiceReceiptItem[];
  total: number;
  transcript: string;
  confidence: number;
};

type UserMeta = { role?: string };

export default function VoiceScreen() {
  const { user, profileId, profileLoading } = useAuth();
  const isShopkeeper =
    (user?.user_metadata as UserMeta | undefined)?.role === "SHOPKEEPER";
  const [isRecording, setIsRecording] = useState(false);
  const [receiptGenerated, setReceiptGenerated] = useState(false);
  const [receiptData, setReceiptData] = useState<VoiceReceipt | null>(null);
  const [saving, setSaving] = useState(false);
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [processingAudio, setProcessingAudio] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);

  const resetSession = useCallback(() => {
    setIsRecording(false);
    setReceiptGenerated(false);
    setReceiptData(null);
    setReceiptSaved(false);
    setProcessingAudio(false);
    recordingRef.current = null;
  }, []);

  const confirmStartNew = () => {
    if (receiptSaved || !receiptData) {
      resetSession();
      return;
    }
    Alert.alert(
      isShopkeeper ? "Start a new receipt?" : "Start a new expense?",
      isShopkeeper
        ? "This draft is not saved yet. You can save it first, or discard and start over."
        : "This draft is not saved yet. You can save it first, or discard and start over.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Discard & start new",
          style: "destructive",
          onPress: resetSession,
        },
      ]
    );
  };

  const buildReceipt = (
    transcript: string,
    items: VoiceReceiptItem[],
    total: number,
    confidence: number
  ): VoiceReceipt => {
    const now = new Date();
    return {
      id: `REC-${Date.now()}`,
      date: now.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      time: now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      items,
      total,
      transcript,
      confidence,
    };
  };

  const startRecording = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Microphone permission required",
          "Please allow microphone access to use voice entry."
        );
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (error) {
      console.error("Voice recording start error:", error);
      Alert.alert("Error", "Failed to start recording");
    }
  };

  const stopRecordingAndProcess = async () => {
    const recording = recordingRef.current;
    if (!recording) return;

    setIsRecording(false);
    setProcessingAudio(true);

    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });

      const audioUri = recording.getURI();
      recordingRef.current = null;

      if (!audioUri) {
        throw new Error("Recording file was not created");
      }

      const transcript = await transcribeVoiceAudio(audioUri);
      const structured = await structureVoiceTranscript(transcript);
      const receipt = buildReceipt(
        transcript,
        structured.items,
        structured.total,
        structured.confidence
      );

      setReceiptSaved(false);
      setReceiptData(receipt);
      setReceiptGenerated(true);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to process voice input";
      Alert.alert("Voice processing failed", message);
      console.error("Voice processing error:", error);
    } finally {
      setProcessingAudio(false);
    }
  };

  const handleVoiceEntry = () => {
    if (processingAudio) return;
    if (isRecording) {
      void stopRecordingAndProcess();
      return;
    }
    if (receiptGenerated) return;
    void startRecording();
  };

  const handleStartNewVoiceConversation = () => {
    if (receiptSaved) resetSession();
    else confirmStartNew();
  };

  const handleShareWhatsApp = () => {
    if (!receiptData) return;

    const head = isShopkeeper
      ? "Receipt Details"
      : "Expense (voice entry)";
    const message = `${head}\n\nDate: ${receiptData.date}\nTime: ${receiptData.time}\n\nItems:\n${receiptData.items
      .map(
        (item) =>
          `${item.name} x${item.quantity} - pkr ${item.price.toFixed(2)}`
      )
      .join("\n")}\n\nTotal: pkr ${receiptData.total.toFixed(2)}`;

    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        }
        Alert.alert("Error", "WhatsApp is not installed on this device");
      })
      .catch((err) => {
        Alert.alert("Error", "Failed to open WhatsApp");
        console.error(err);
      });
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
      Alert.alert(
        "Profile missing",
        "Your profile is not set up yet. Check your connection and try again."
      );
      return;
    }

    setSaving(true);
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session) {
        Alert.alert(
          "Authentication Error",
          "Your session has expired. Please log in again."
        );
        router.replace("/(auth)/login");
        return;
      }

      const lineItems = receiptData.items.map((item) => ({
        item_name: item.name,
        quantity: item.quantity,
        price: item.price,
      }));
      const total = lineItems.reduce(
        (sum, it) => sum + it.quantity * it.price,
        0
      );
      const now = new Date().toISOString();

      if (isShopkeeper) {
        if (receiptData.items.length === 0) {
          Alert.alert(
            "No items parsed",
            "We could not read line items from your voice. Try again, or create the sale in Receipts."
          );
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
            source: "voice",
          });
          inventoryRefetchEvents.emit();
          setReceiptSaved(true);
          Alert.alert(
            "Saved",
            "Sale recorded and stock updated. Home shows COGS and net profit for this month."
          );
        } else {
          const details = [
            notFound.length
              ? `Not in stock (add in Stock or fix spelling to match, e.g. “Rice”): ${notFound.join(", ")}.`
              : "",
            notEnough.length
              ? `Not enough stock: ${notEnough.join("; ")}.`
              : "",
          ]
            .filter(Boolean)
            .join("\n\n");

          await new Promise<void>((resolve) => {
            Alert.alert(
              "Could not match full sale to your stock",
              details +
                "\n\nYou can save as money-only (no stock change, no COGS) or go to Stock and fix, then try again.",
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
                        source: "voice",
                        happenedAt: now,
                      });
                      setReceiptSaved(true);
                      Alert.alert(
                        "Saved (no stock change)",
                        "Revenue is in Analytics and Home, but quantities on the Stock tab are unchanged. To deduct inventory, use Receipts and pick real products, or match voice line names to your product names, then try again."
                      );
                    } catch (err) {
                      const m =
                        err instanceof Error ? err.message : "Failed to save";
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
        const noteJson = buildVoiceExpenseNotePayload(lineItems);
        await createFinanceRecord(session.access_token, {
          recordType: "expense",
          amount: total,
          category: "Voice",
          note: noteJson,
          source: "voice",
          happenedAt: now,
        });
        setReceiptSaved(true);
        Alert.alert("Saved", "Expense added to your records.");
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to save receipt";
      Alert.alert("Error", message);
      console.error("Voice save receipt error:", e);
    } finally {
      setSaving(false);
    }
  };

  const micDisabled = processingAudio || receiptGenerated;
  const showSecondaryHint =
    receiptGenerated && receiptData && !receiptSaved && !isRecording;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={["bottom"]}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-6 pt-2">
          {/* Intro */}
          <View className="bg-white rounded-xl p-5 mb-5 shadow-sm border border-gray-100">
            <Text className="text-gray-900 text-base font-semibold mb-2">
              {isShopkeeper ? "Speak your sale" : "Speak your spending"}
            </Text>
            <Text className="text-gray-600 text-sm leading-5">
              {isShopkeeper
                ? "Tap the mic and say each item with quantity and price per unit. We match names to your Stock (e.g. saying “rice” matches “Rice”) and reduce stock when you save."
                : "Tap the microphone to capture what you bought. It will be saved as a personal expense—not a business sale."}
            </Text>
            <Text className="text-gray-500 text-xs mt-3 italic">
              {isShopkeeper
                ? 'Example: "two kilo rice at one hundred" — add those products in Stock first.'
                : 'Example: "two bread at twenty, five eggs at twenty five"'}
            </Text>
          </View>

          {/* Mic */}
          <View className="items-center mb-6">
            <TouchableOpacity
              onPress={handleVoiceEntry}
              disabled={micDisabled}
              activeOpacity={0.85}
              className={`w-36 h-36 rounded-full items-center justify-center shadow-lg ${
                isRecording
                  ? "bg-red-500"
                  : "bg-primary"
              } ${micDisabled ? "opacity-90" : ""}`}
              style={
                !isRecording && !micDisabled
                  ? { shadowColor: primary, shadowOpacity: 0.35, shadowRadius: 12 }
                  : undefined
              }
            >
              <FontAwesome
                name={isRecording ? "stop" : "microphone"}
                size={52}
                color="white"
              />
            </TouchableOpacity>
            <Text className="text-gray-600 text-sm mt-4 text-center px-4">
              {isRecording
                ? "Listening…"
                : processingAudio
                  ? "Processing audio…"
                : receiptGenerated
                  ? isShopkeeper
                    ? "Use “New voice receipt” below, then you can record again"
                    : "Use “New voice entry” below, then you can record again"
                  : "Tap to start recording"}
            </Text>
          </View>

          {receiptGenerated && receiptData && (
            <>
              <View className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-4">
                <View className="flex-row items-center">
                  <FontAwesome name="check-circle" size={22} color="#059669" />
                  <Text className="text-emerald-900 font-semibold ml-2 flex-1">
                    Items captured
                  </Text>
                </View>
                <Text className="text-emerald-800 text-sm mt-1">
                  Review the total, then save or share. You can always start
                  over with the button below.
                </Text>
                <Text className="text-emerald-900 text-xs mt-2">
                  Confidence: {(receiptData.confidence * 100).toFixed(0)}%
                </Text>
              </View>

              <View className="bg-white rounded-xl p-5 mb-5 shadow-sm border border-gray-100">
                <Text className="text-lg font-bold text-gray-900 mb-4">
                  {isShopkeeper ? "Receipt preview" : "Expense preview"}
                </Text>
                <View className="border-t border-gray-100 pt-4">
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-gray-500">Date</Text>
                    <Text className="text-gray-900 font-medium">
                      {receiptData.date}
                    </Text>
                  </View>
                  <View className="flex-row justify-between mb-4">
                    <Text className="text-gray-500">Time</Text>
                    <Text className="text-gray-900 font-medium">
                      {receiptData.time}
                    </Text>
                  </View>
                  <View className="mb-4 bg-gray-50 rounded-lg p-3">
                    <Text className="text-gray-500 text-xs mb-1">
                      Transcript
                    </Text>
                    <Text className="text-gray-700 text-sm">
                      {receiptData.transcript}
                    </Text>
                  </View>
                  <View className="border-t border-gray-100 pt-4 mb-2">
                    <Text className="text-gray-900 font-semibold mb-3">
                      Line items
                    </Text>
                    {receiptData.items.map((item, index) => (
                      <View
                        key={index}
                        className="flex-row justify-between mb-2 pb-2 border-b border-gray-50"
                      >
                        <Text className="text-gray-700 flex-1 pr-2">
                          {item.name}{" "}
                          <Text className="text-gray-500">×{item.quantity}</Text>
                        </Text>
                        <Text className="text-gray-900 font-semibold">
                          pkr {item.price.toFixed(2)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View className="flex-row justify-between items-center bg-gray-50 rounded-lg p-4 mt-2">
                    <Text className="text-lg font-bold text-gray-900">
                      Total
                    </Text>
                    <Text className="text-xl font-bold text-primary">
                      pkr {receiptData.total.toFixed(2)}
                    </Text>
                  </View>
                  {receiptSaved && (
                    <View className="mt-4 flex-row items-center justify-center bg-primary/10 py-2 rounded-lg">
                      <FontAwesome name="lock" size={14} color={primary} />
                      <Text className="text-primary font-semibold text-sm ml-2">
                        Saved to your account
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </>
          )}

          {/* Primary: new receipt (when draft or saved exists) */}
          {receiptGenerated && receiptData && (
            <TouchableOpacity
              onPress={handleStartNewVoiceConversation}
              className="bg-white border-2 border-primary rounded-xl py-4 px-4 flex-row items-center justify-center mb-4"
              activeOpacity={0.8}
            >
              <FontAwesome name="refresh" size={18} color={primary} />
              <Text className="text-primary font-bold text-base ml-2">
                {receiptSaved
                  ? isShopkeeper
                    ? "New voice receipt"
                    : "New voice entry"
                  : isShopkeeper
                    ? "Discard & new voice receipt"
                    : "Discard & new voice entry"}
              </Text>
            </TouchableOpacity>
          )}

          {receiptGenerated && receiptData && (
            <View className="gap-3 mb-4">
              <Button
                title={
                  receiptSaved
                    ? "Saved"
                    : isShopkeeper
                      ? "Save to my records"
                      : "Save expense"
                }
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
                activeOpacity={0.7}
              >
                <Text className="text-primary font-semibold text-base">
                  {isShopkeeper ? "View all receipts" : "View all activity"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {showSecondaryHint && (
            <View className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <Text className="text-amber-900 text-xs text-center">
                {isShopkeeper
                  ? 'Save this receipt to sync it, or use "Discard & new voice receipt" to start over.'
                  : 'Save this expense to sync it, or use "Discard & new voice entry" to start over.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
