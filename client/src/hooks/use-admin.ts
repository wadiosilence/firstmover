import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./use-auth";

interface AdminCheckResult {
  isAdmin: boolean;
}

async function checkAdmin(): Promise<AdminCheckResult> {
  const response = await fetch("/api/admin/check", {
    credentials: "include",
  });

  if (response.status === 401 || response.status === 403) {
    return { isAdmin: false };
  }

  if (!response.ok) {
    return { isAdmin: false };
  }

  return response.json();
}

export function useAdmin() {
  const { isAuthenticated } = useAuth();

  const { data, isLoading } = useQuery<AdminCheckResult>({
    queryKey: ["/api/admin/check"],
    queryFn: checkAdmin,
    enabled: isAuthenticated,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  return {
    isAdmin: data?.isAdmin ?? false,
    isLoading,
  };
}
