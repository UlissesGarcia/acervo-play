import { supabase } from "@/integrations/supabase/client";

export function validateCover(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
  }
  if (file.size > 5 * 1024 * 1024) throw new Error("A capa deve ter no máximo 5 MB.");
}

export async function uploadCover(file: File) {
  validateCover(file);
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
  const path = `covers/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("books").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}