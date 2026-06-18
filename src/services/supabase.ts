import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import Constants from "expo-constants";
import { Platform } from "react-native";

// You'll need to set these in your environment or app.json
const supabaseUrl =
  Constants.expoConfig?.extra?.supabaseUrl ||
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  "https://placeholder.supabase.co";
const supabaseAnonKey =
  Constants.expoConfig?.extra?.supabaseAnonKey ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  "placeholder-key";

// Debug: Log what we're using (only in development)
if (__DEV__) {
  console.log("🔧 Supabase Config:", {
    url: supabaseUrl?.substring(0, 30) + "...",
    key: supabaseAnonKey?.substring(0, 20) + "...",
    fromExpoConfig: !!Constants.expoConfig?.extra?.supabaseUrl,
    fromEnv: !!process.env.EXPO_PUBLIC_SUPABASE_URL,
  });
}

if (
  supabaseUrl === "https://placeholder.supabase.co" ||
  supabaseAnonKey === "placeholder-key"
) {
  console.warn(
    "⚠️ Supabase URL and Anon Key must be set in app.json or environment variables.\n" +
      "Please update app.json with your Supabase credentials:\n" +
      '  "extra": {\n' +
      '    "supabaseUrl": "YOUR_SUPABASE_URL",\n' +
      '    "supabaseAnonKey": "YOUR_SUPABASE_ANON_KEY"\n' +
      "  }"
  );
}

const webStorage = {
  getItem: async (key: string) =>
    typeof window !== "undefined" ? window.localStorage.getItem(key) : null,
  setItem: async (key: string, value: string) => {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  },
};

const authStorage = Platform.OS === "web" ? webStorage : AsyncStorage;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
