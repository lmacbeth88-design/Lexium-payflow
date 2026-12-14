import Image from "next/image";
import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Image
        src="/logo-payflow.png"
        alt="Logo Lexium PayFlow"
        width={40}
        height={40}
        className="rounded-md"
        priority
      />
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-[-0.02em] text-ink-foreground">
          Lexium
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
          PayFlow
        </p>
      </div>
    </div>
  );
}
