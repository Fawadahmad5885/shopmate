import { primary, secondary } from "../../constants/Colors";

/**
 * Profile tab: same accent as app primary (from Colors).
 * primarySoft / primaryMuted use 8-digit hex (alpha) for React Native.
 */
const primarySoft = `${primary}20`;
const primaryMuted = `${primary}15`;

export const profileScreenTheme = {
  primary,
  primarySoft,
  primaryMuted,
  secondary,
  bg: "#f8fafc",
  card: "#ffffff",
  text: "#0f172a",
  textMuted: "#64748b",
  textFaint: "#94a3b8",
  border: "#e2e8f0",
  borderStrong: "#cbd5e1",
  danger: "#dc2626",
  dangerSoft: "#fef2f2",
  shadow: {
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
} as const;
