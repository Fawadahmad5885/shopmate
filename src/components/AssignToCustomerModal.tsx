import Input from "@/src/components/Input";
import {
  assignSaleToCustomer,
  createCustomer,
  fetchCustomers,
  type ShopCustomerResponse,
} from "@/src/services/customersApi";
import { supabase } from "@/src/services/supabase";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Props = {
  visible: boolean;
  saleRecordId: string;
  saleAmount: number;
  onClose: () => void;
  onAssigned: (customerName: string) => void;
};

function formatPkr(n: number) {
  return `PKR ${n.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AssignToCustomerModal({
  visible,
  saleRecordId,
  saleAmount,
  onClose,
  onAssigned,
}: Props) {
  const [customers, setCustomers] = useState<ShopCustomerResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [creating, setCreating] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const rows = await fetchCustomers(session.access_token);
      setCustomers(rows);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not load customers";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setShowAdd(false);
      setNewName("");
      setNewPhone("");
      void loadCustomers();
    }
  }, [visible, loadCustomers]);

  const handleAssign = async (customerId: string) => {
    setAssigningId(customerId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        Alert.alert("Session expired", "Please log in again.");
        return;
      }
      const result = await assignSaleToCustomer(
        session.access_token,
        customerId,
        saleRecordId
      );
      onAssigned(result.customerName);
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not assign sale";
      Alert.alert("Error", msg);
    } finally {
      setAssigningId(null);
    }
  };

  const handleCreateAndAssign = async () => {
    const name = newName.trim();
    if (!name) {
      Alert.alert("Name required", "Enter the customer name.");
      return;
    }
    setCreating(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        Alert.alert("Session expired", "Please log in again.");
        return;
      }
      const created = await createCustomer(session.access_token, {
        name,
        phone: newPhone.trim() || undefined,
      });
      await handleAssign(created.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not create customer";
      Alert.alert("Error", msg);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="bg-white rounded-t-3xl max-h-[85%] px-5 pt-5 pb-8">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xl font-bold text-slate-900">Add to customer account</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <FontAwesome name="times" size={22} color="#64748b" />
            </Pressable>
          </View>
          <Text className="text-slate-500 text-sm mb-4">
            Sale total {formatPkr(saleAmount)} will be added to the customer&apos;s on-account
            balance.
          </Text>

          {!showAdd ? (
            <>
              <TouchableOpacity
                onPress={() => setShowAdd(true)}
                className="flex-row items-center justify-center py-3 mb-3 rounded-xl border border-dashed border-primary bg-primary/5"
              >
                <FontAwesome name="user-plus" size={16} color="#49A99E" />
                <Text className="text-primary font-semibold ml-2">Register new customer</Text>
              </TouchableOpacity>

              {loading ? (
                <View className="py-10 items-center">
                  <ActivityIndicator color="#49A99E" />
                </View>
              ) : customers.length === 0 ? (
                <Text className="text-slate-500 text-center py-6">
                  No customers yet. Register one above.
                </Text>
              ) : (
                <FlatList
                  data={customers}
                  keyExtractor={(c) => c.id}
                  style={{ maxHeight: 360 }}
                  renderItem={({ item }) => {
                    const bal = parseFloat(item.accountBalance) || 0;
                    const busy = assigningId === item.id;
                    return (
                      <TouchableOpacity
                        onPress={() => void handleAssign(item.id)}
                        disabled={!!assigningId}
                        className="flex-row items-center py-3.5 border-b border-slate-100"
                      >
                        <View className="w-10 h-10 rounded-full bg-slate-100 items-center justify-center mr-3">
                          <Text className="text-primary font-bold">
                            {item.name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="font-semibold text-slate-900">{item.name}</Text>
                          {item.phone ? (
                            <Text className="text-xs text-slate-500">{item.phone}</Text>
                          ) : null}
                          <Text className="text-xs text-slate-400 mt-0.5">
                            Balance {formatPkr(bal)}
                          </Text>
                        </View>
                        {busy ? (
                          <ActivityIndicator size="small" color="#49A99E" />
                        ) : (
                          <FontAwesome name="chevron-right" size={14} color="#94a3b8" />
                        )}
                      </TouchableOpacity>
                    );
                  }}
                />
              )}
            </>
          ) : (
            <View>
              <Input
                label="Customer name"
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g. Ali Khan"
              />
              <Input
                label="Phone (optional)"
                value={newPhone}
                onChangeText={setNewPhone}
                placeholder="03xx…"
                keyboardType="phone-pad"
              />
              <View className="flex-row gap-2 mt-2">
                <TouchableOpacity
                  onPress={() => setShowAdd(false)}
                  className="flex-1 py-3 rounded-lg bg-slate-100 items-center"
                >
                  <Text className="text-slate-700 font-semibold">Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleCreateAndAssign()}
                  disabled={creating}
                  className="flex-1 py-3 rounded-lg bg-primary items-center"
                >
                  {creating ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-white font-semibold">Save & assign</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
