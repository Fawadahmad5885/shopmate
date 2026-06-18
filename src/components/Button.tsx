import React from "react";
import { ActivityIndicator, Text, TouchableOpacity } from "react-native";

interface ButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  className?: string;
}

export default function Button({
  title,
  onPress,
  loading = false,
  variant = "primary",
  disabled = false,
  className = "",
}: ButtonProps) {
  const baseClasses = "px-6 py-3 rounded-lg items-center justify-center";
  const variantClasses = {
    primary: "bg-primary",
    secondary: "bg-secondary",
    danger: "bg-red-600",
  };
  const disabledClasses = disabled || loading ? "opacity-50" : "";

  return (
    <TouchableOpacity
      className={`${baseClasses} ${variantClasses[variant]} ${disabledClasses} ${className}`}
      onPress={onPress}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color="white" />
      ) : (
        <Text className="text-white text-base font-semibold">{title}</Text>
      )}
    </TouchableOpacity>
  );
}
