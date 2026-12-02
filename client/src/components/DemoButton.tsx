import { useMutation, useQuery } from "@tanstack/react-query";
import { PlayCircle } from "lucide-react";
import { useLocation } from "wouter";
import { api, queryClient } from "@/lib/api";
import { Button, errorMessage, useToast } from "@/components/ui";

/** Opens the shared sample restaurant. Hidden when the demo is turned off on the server. */
export function DemoButton({ size = "lg", className }: { size?: "md" | "lg"; className?: string }) {
  const [, navigate] = useLocation();
  const toast = useToast();
  const config = useQuery<{ demoEnabled: boolean }>({ queryKey: ["/api/config"] });
  const start = useMutation({
    mutationFn: () => api("POST", "/api/auth/demo"),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/app");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  if (!config.data?.demoEnabled) return null;
  return (
    <Button variant="secondary" size={size} className={className} loading={start.isPending} onClick={() => start.mutate()}>
      {!start.isPending && <PlayCircle className="h-5 w-5" aria-hidden />}
      Try the Live Demo
    </Button>
  );
}
