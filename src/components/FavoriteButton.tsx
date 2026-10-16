import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function useFavorites(userId?: string) {
  return useQuery({
    queryKey: ["favorites", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase.from("favorites").select("book_id").eq("user_id", userId!);
      return new Set((data ?? []).map((f) => f.book_id));
    },
  });
}

export function FavoriteButton({ userId, bookId, className = "" }: { userId: string; bookId: string; className?: string }) {
  const qc = useQueryClient();
  const favs = useFavorites(userId);
  const isFav = favs.data?.has(bookId) ?? false;

  const toggle = useMutation({
    mutationFn: async () => {
      if (isFav) {
        const { error } = await supabase.from("favorites").delete().eq("user_id", userId).eq("book_id", bookId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("favorites").insert({ user_id: userId, book_id: bookId });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["favorites"] }),
    onError: () => toast.error("Não foi possível atualizar favoritos"),
  });

  return (
    <button
      type="button"
      aria-label={isFav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      title={isFav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle.mutate(); }}
      className={`rounded-full bg-card/90 p-1.5 shadow ${className}`}
    >
      <Heart className={`h-4 w-4 ${isFav ? "fill-red-500 text-red-500" : "text-muted-foreground"}`} />
    </button>
  );
}
