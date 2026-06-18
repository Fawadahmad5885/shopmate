// Re-export useAuth from AuthContext to maintain backward compatibility
// All components should use this hook, which now uses the centralized AuthContext
export { useAuth } from "@/src/context/AuthContext";
