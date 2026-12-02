import { QueryClient, useQuery } from "@tanstack/react-query";
import type { Restaurant, User } from "@shared/schema";

export class ApiError extends Error {
  status: number;
  field?: string;
  code?: string;
  constructor(status: number, message: string, field?: string, code?: string) {
    super(message);
    this.status = status;
    this.field = field;
    this.code = code;
  }
}

/** Calls the server. Throws an ApiError whose message is safe to show to the user. */
export async function api<T = unknown>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: method === "GET" || method === "DELETE" ? undefined : { "Content-Type": "application/json" },
      body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.message ?? "Something went wrong. Please try again.", data?.field, data?.code);
  }
  return data as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: ({ queryKey }) => api("GET", queryKey[0] as string),
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
});

export type Me = { user: Omit<User, "passwordHash">; restaurant: Restaurant } | null;

export function useMe() {
  return useQuery<Me>({ queryKey: ["/api/auth/me"] });
}

/** Refreshes every screen's data after a change. */
export function refreshAll() {
  return queryClient.invalidateQueries();
}
