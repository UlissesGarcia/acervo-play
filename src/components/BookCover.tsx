import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";

export function BookCover({ path, title, author, compact = false, small = false, publicUrl }: {
  path: string | null; title: string; author?: string | null; compact?: boolean; small?: boolean; publicUrl?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cover = useQuery({
    queryKey: ["bookCover", path],
    enabled: Boolean(path) && !publicUrl,
    queryFn: async () => {
      if (!path) return null;
      const { data, error } = await supabase.storage.from("books").createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 45 * 60 * 1000,
    refetchInterval: 45 * 60 * 1000,
  });
  const url = publicUrl ?? cover.data;
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-lg bg-hero text-primary-foreground shadow-md ${compact ? "w-12 shrink-0" : "w-full transition group-hover:-translate-y-1"}`}>
      {url && url !== failedUrl ? (
        <img src={url} alt={`Capa de ${title}`} className="h-full w-full object-contain" loading="lazy" onError={() => setFailedUrl(url)} />
      ) : (
        <div className={`flex h-full flex-col justify-between ${compact ? "items-center justify-center p-2" : small ? "gap-2 p-2" : "p-4"}`}>
          <BookOpen className="h-5 w-5 shrink-0 text-accent" />
          {!compact && <div><p className={`break-words font-serif font-bold leading-tight ${small ? "text-xs sm:text-sm" : "text-lg"}`}>{title}</p>{author && <p className={`mt-1 opacity-80 ${small ? "text-[9px] sm:text-[10px]" : "text-xs"}`}>{author}</p>}</div>}
        </div>
      )}
    </div>
  );
}