import { Crown } from "lucide-react";

interface ProBadgeProps {
  className?: string;
  size?: "sm" | "md";
}

export function ProBadge({ className = "", size = "sm" }: ProBadgeProps) {
  const sizeClasses = size === "sm" 
    ? "text-[10px] px-1.5 py-0.5 gap-0.5" 
    : "text-xs px-2 py-1 gap-1";

  return (
    <span
      className={`inline-flex items-center font-semibold rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white ${sizeClasses} ${className}`}
      data-testid="badge-pro"
    >
      <Crown className={size === "sm" ? "w-2.5 h-2.5" : "w-3 h-3"} />
      PRO
    </span>
  );
}
