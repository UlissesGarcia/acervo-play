import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 120 88" fill="none" className={cn("shrink-0 text-primary", className)} aria-hidden="true">
    <g stroke="currentColor" strokeWidth="4.5" strokeLinecap="round"><path d="M60 5v31M50 13v15M40 20v6M70 13v15M80 20v6" /></g>
    <g fill="currentColor"><path d="M60 75C43 48 25 34 17 33L10 51C30 51 47 59 60 75ZM60 75C77 48 95 34 103 33L110 51C90 51 73 59 60 75Z"/><path d="M60 82C39 63 21 61 7 62L3 72C23 69 42 73 60 86C78 73 97 69 117 72L113 62C99 61 81 63 60 82Z"/><path d="M60 69C49 44 32 28 23 26L19 32C38 41 50 55 60 69ZM60 69C71 44 88 28 97 26L101 32C82 41 70 55 60 69Z"/></g>
  </svg>;
}

export function Brand({ className, stacked = false }: { className?: string; stacked?: boolean }) {
  return <span className={cn("inline-flex text-foreground", stacked ? "flex-col items-center gap-2" : "items-center gap-2.5", className)}>
    <BrandMark className={stacked ? "h-20 w-28" : "h-10 w-14"} />
    <span className="text-center"><span className={cn("block font-serif font-medium leading-none", stacked ? "text-5xl sm:text-6xl" : "text-2xl")}>ACERVO</span><span className="brand-subtitle mt-1.5 block text-[10px] font-semibold text-primary">— D I G I T A L —</span></span>
  </span>;
}