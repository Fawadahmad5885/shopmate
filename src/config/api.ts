/**
 * Set at build time via EXPO_PUBLIC_API_BASE_URL (EAS / .env).
 * For local dev on a phone, use your PC's LAN IP — not localhost.
 */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://192.168.171.1:3000/api";
