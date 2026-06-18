import { supabase } from "@/src/services/supabase";
import type { User } from "@supabase/supabase-js";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useState } from "react";

type SignUpRole = "USER" | "SHOPKEEPER";

type AuthContextType = {
  user: User | null;
  /** profiles.id — required for finance_records.user_id and RLS */
  profileId: string | null;
  profileLoading: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<any>;
  signUp: (
    email: string,
    password: string,
    name: string,
    role: SignUpRole,
    shopName?: string,
    phone?: string
  ) => Promise<any>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchProfileId(authUserId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error) {
    console.error("fetchProfileId:", error);
    return null;
  }
  return data?.id ?? null;
}

/**
 * Ensures a profiles row exists for this auth user (e.g. signed up before app used profiles).
 */
async function ensureProfileForUser(user: User): Promise<string | null> {
  const existing = await fetchProfileId(user.id);
  if (existing) return existing;

  const email = user.email?.trim() || "";
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const name =
    (typeof meta?.name === "string" && meta.name) ||
    email.split("@")[0] ||
    "User";
  const role = meta?.role as string | undefined;
  const userType = role === "SHOPKEEPER" ? "shopkeeper" : "personal";
  const shopName = typeof meta?.shop_name === "string" ? meta.shop_name : undefined;

  if (!email) {
    console.warn("ensureProfileForUser: missing email on user, cannot create profile");
    return null;
  }
  const nowIso = new Date().toISOString();

  const { data: profile, error: insErr } = await supabase
    .from("profiles")
    .insert({
      auth_user_id: user.id,
      name,
      email,
      user_type: userType,
      status: "active",
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select("id")
    .single();

  if (insErr) {
    if (insErr.code === "23505") {
      return fetchProfileId(user.id);
    }
    console.error("ensureProfileForUser insert:", insErr);
    return null;
  }

  if (userType === "shopkeeper" && shopName?.trim() && profile?.id) {
    const { error: shopErr } = await supabase.from("shop_profiles").insert({
      profile_id: profile.id,
      shop_name: shopName.trim(),
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (shopErr) console.error("ensureProfileForUser shop_profiles:", shopErr);
  }

  return profile?.id ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const resolveProfile = async (u: User | null) => {
      if (!u) {
        setProfileId(null);
        setProfileLoading(false);
        return;
      }
      setProfileLoading(true);
      const id = await ensureProfileForUser(u);
      setProfileId(id);
      setProfileLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user ?? null;
      setUser(u);
      setLoading(false);
      void resolveProfile(u);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfileId(null);
        setProfileLoading(false);
        setLoading(false);
        return;
      }
      const u = session?.user ?? null;
      setUser(u);
      setLoading(false);
      void resolveProfile(u);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  };

  const signUp = async (
    email: string,
    password: string,
    name: string,
    role: SignUpRole,
    shopName?: string,
    phone?: string
  ) => {
    if (!email || !email.trim()) {
      const err: any = new Error("Email is required");
      err.status = 422;
      err.statusCode = 422;
      throw err;
    }

    // Supabase default minimum is 8; dashboard may add character-class rules (422 weak_password).
    if (!password || password.length < 8) {
      const err: any = new Error("Password must be at least 8 characters");
      err.status = 422;
      err.statusCode = 422;
      err.code = "client_validation";
      throw err;
    }

    // Only send string metadata; null values have caused edge issues with some API versions.
    const userData: Record<string, string> = { role: role || "USER" };
    if (name.trim()) userData.name = name.trim();
    if (role === "SHOPKEEPER" && shopName?.trim()) userData.shop_name = shopName.trim();
    if (phone?.trim()) userData.phone = phone.trim();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: userData },
    });

    if (error) {
      const e = error as any;
      const enhancedError: any = new Error(error.message);
      enhancedError.status = error.status;
      enhancedError.statusCode = error.status;
      /** Preserve e.g. weak_password — do not use HTTP status as code */
      enhancedError.code = e.code ?? (error.status != null ? String(error.status) : undefined);
      enhancedError.originalError = error;
      if (Array.isArray(e.reasons) && e.reasons.length) {
        enhancedError.weakPasswordReasons = e.reasons;
      }
      if (e.details) enhancedError.details = e.details;
      if (e.hint) enhancedError.hint = e.hint;
      throw enhancedError;
    }

    // With a session (e.g. email confirmation off), create profile if missing. With email
    // confirmation on, there is no session here — use auth_profile_trigger.sql in Supabase.
    if (data.user && data.session) {
      await ensureProfileForUser(data.user);
    }

    return data;
  };

  const signOut = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signOut();
      if (error) {
        setLoading(false);
        throw error;
      }
      setUser(null);
      setProfileId(null);
      setProfileLoading(false);
      setLoading(false);
      setTimeout(() => {
        try {
          router.replace("/");
        } catch (navError) {
          console.error("Navigation error:", navError);
          router.replace("/(auth)/login");
        }
      }, 50);
    } catch (error) {
      console.error("Sign out error:", error);
      setUser(null);
      setProfileId(null);
      setProfileLoading(false);
      setLoading(false);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profileId,
        profileLoading,
        loading,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
