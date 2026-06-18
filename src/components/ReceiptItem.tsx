import { ReceiptItem as ReceiptItemType } from "@/src/types";
import React from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface ReceiptItemProps {
  item: ReceiptItemType;
  onRemove?: () => void;
  showRemove?: boolean;
}

export default function ReceiptItem({
  item,
  onRemove,
  showRemove = false,
}: ReceiptItemProps) {
  const total = item.quantity * item.price;

  return (
    <View className="flex-row items-center justify-between p-4 bg-white rounded-lg mb-2 border border-gray-200">
      <View className="flex-1">
        <Text className="text-base font-semibold text-gray-900">
          {item.item_name}
        </Text>
        <Text className="text-sm text-gray-600 mt-1">
          Qty: {item.quantity} × pkr {item.price.toFixed(2)} = pkr {total.toFixed(2)}
        </Text>
      </View>
      {showRemove && onRemove && (
        <TouchableOpacity
          onPress={onRemove}
          className="ml-4 bg-red-500 px-3 py-2 rounded-lg"
        >
          <Text className="text-white text-sm font-medium">Remove</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
