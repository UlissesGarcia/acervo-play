export function expiryNotice(expiresAt: string | null, active: boolean, now = Date.now()) {
  if (!expiresAt || !active) return null;
  const remaining = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(remaining) || remaining <= 0 || remaining > 7 * 86_400_000) return null;
  const days = Math.ceil(remaining / 86_400_000);
  const date = new Date(expiresAt).toLocaleDateString("pt-BR");
  return { id: expiresAt, days, title: "Sua assinatura está perto de vencer", body: `Sua conta vence em ${days} ${days === 1 ? "dia" : "dias"}, em ${date}. Fale com o suporte para manter seu acesso.` };
}