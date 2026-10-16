import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { requestSpeech } from "@/lib/speech.server";

const VOICES = ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"];
const STYLES: Record<string, string> = {
  natural: "Leia em português do Brasil, com voz natural e agradável",
  calmo: "Leia em português do Brasil, de forma calma e suave, como um audiolivro relaxante",
  animado: "Leia em português do Brasil, com entusiasmo e energia",
  dramatico: "Leia em português do Brasil, de forma expressiva e dramática, como um narrador de histórias",
};
const PACES: Record<string, string> = { lento: ", em ritmo lento", normal: "", rapido: ", em ritmo rápido" };

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return Response.json({ error: "Não autenticado" }, { status: 401 });
        const sb = createClient(process.env['SUPABASE_URL']!, process.env['SUPABASE_PUBLISHABLE_KEY']!, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: u } = await sb.auth.getUser(token);
        if (!u.user) return Response.json({ error: "Não autenticado" }, { status: 401 });
        const { data: ok } = await sb.rpc("has_access", { _uid: u.user.id });
        if (!ok) return Response.json({ error: "Assinatura inativa" }, { status: 403 });

        const body = (await request.json().catch(() => ({}))) as { text?: string; voice?: string; style?: string; pace?: string };
        const text = (body.text ?? "").trim().slice(0, 4000);
        if (!text) return Response.json({ error: "Selecione um texto" }, { status: 400 });
        const voice = VOICES.includes(body.voice ?? "") ? body.voice! : "Kore";
        const prompt = `${STYLES[body.style ?? ""] ?? STYLES['natural']}${PACES[body.pace ?? ""] ?? ""}: ${text}`;

        const apiKey = process.env['LOVABLE_API_KEY'];
        if (!apiKey) return Response.json({ error: "Serviço de voz não configurado" }, { status: 500 });
        const upstream = await requestSpeech(
          { baseURL: "https://ai.gateway.lovable.dev", apiKey, model: "google/gemini-3.1-flash-tts-preview", voice },
          prompt,
        );
        if (!upstream.ok) {
          const t = await upstream.text();
          let msg = "Não foi possível gerar o áudio.";
          if (upstream.status === 402) msg = "Créditos de IA esgotados. Fale com o administrador.";
          else if (upstream.status === 429) msg = "Muitas solicitações. Tente novamente em instantes.";
          else { try { msg = JSON.parse(t)?.error?.message ?? JSON.parse(t)?.message ?? msg; } catch {} }
          return Response.json({ error: msg }, { status: upstream.status });
        }
        return new Response(upstream.body, {
          status: 200,
          headers: { "Content-Type": upstream.headers.get("content-type") ?? "audio/wav", "Cache-Control": "no-cache" },
        });
      },
    },
  },
});
