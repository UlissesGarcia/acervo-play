package com.ulissesgarcia.acervoplay;

import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Bridge between the reader and the native narration queue. Uses only voices installed on the device. */
@CapacitorPlugin(name = "NativeNarration")
public class NativeNarrationPlugin extends Plugin {

    static final int MAX_CHUNKS_PER_CALL = 5000;
    static final int MAX_CHUNK_LENGTH = 3900;
    static final long MAX_LEASE_MS = 12L * 60L * 60L * 1000L;
    private static final long VOICES_TIMEOUT_MS = 6000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<PluginCall> pendingVoiceCalls = new ArrayList<>();
    private final NarrationSession.Listener listener = state -> notifyListeners("state", state);

    private TextToSpeech voicesEngine;
    // 0 = starting, 1 = ready, -1 = unavailable
    private int engineStatus = 0;

    @Override
    public void load() {
        NarrationSession.setListener(listener);
        main.post(() -> voicesEngine = new TextToSpeech(getContext(), status -> {
            List<PluginCall> waiting;
            synchronized (pendingVoiceCalls) {
                engineStatus = status == TextToSpeech.SUCCESS ? 1 : -1;
                waiting = new ArrayList<>(pendingVoiceCalls);
                pendingVoiceCalls.clear();
            }
            for (PluginCall call : waiting) answerVoices(call);
        }));
    }

    @PluginMethod
    public void capabilities(PluginCall call) {
        JSObject result = new JSObject();
        result.put("version", 2);
        synchronized (pendingVoiceCalls) {
            result.put("localVoices", engineStatus != -1);
        }
        result.put("backgroundAudio", true);
        result.put("ownsQueue", true);
        result.put("boundaries", Build.VERSION.SDK_INT >= Build.VERSION_CODES.O);
        call.resolve(result);
    }

    @PluginMethod
    public void voices(PluginCall call) {
        synchronized (pendingVoiceCalls) {
            if (engineStatus == 0) {
                pendingVoiceCalls.add(call);
                main.postDelayed(() -> {
                    boolean expired;
                    synchronized (pendingVoiceCalls) {
                        expired = pendingVoiceCalls.remove(call);
                    }
                    if (expired) call.reject("A voz do aparelho não respondeu. Tente novamente.", "VOICES_TIMEOUT");
                }, VOICES_TIMEOUT_MS);
                return;
            }
        }
        answerVoices(call);
    }

    private void answerVoices(PluginCall call) {
        if (engineStatus != 1 || voicesEngine == null) {
            call.reject(
                "A voz do aparelho não está disponível. Verifique \"Saída de texto para fala\" nas configurações do Android.",
                "VOICES_UNAVAILABLE");
            return;
        }
        JSArray list = new JSArray();
        try {
            Set<Voice> voices = voicesEngine.getVoices();
            if (voices != null) {
                for (Voice voice : voices) {
                    Set<String> features = voice.getFeatures();
                    boolean installed = features == null
                        || !features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                    // Only voices that run on the device itself, with no network or paid service.
                    if (voice.isNetworkConnectionRequired() || !installed) continue;
                    JSObject item = new JSObject();
                    item.put("id", voice.getName());
                    item.put("name", voice.getName());
                    item.put("lang", voice.getLocale().toLanguageTag());
                    item.put("local", true);
                    list.put(item);
                }
            }
        } catch (RuntimeException error) {
            call.reject("Não foi possível listar as vozes do aparelho.", "VOICES_FAILED", error);
            return;
        }
        JSObject result = new JSObject();
        result.put("voices", list);
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        String sessionId = call.getString("sessionId", "");
        if (sessionId == null || sessionId.isEmpty() || sessionId.length() > 100) {
            call.reject("Sessão de leitura inválida.", "INVALID_QUEUE");
            return;
        }
        List<NarrationSession.Chunk> chunks;
        try {
            chunks = readChunks(call.getArray("chunks"));
        } catch (IllegalArgumentException | JSONException error) {
            call.reject("Não há texto para narrar nesta parte do livro.", "INVALID_QUEUE");
            return;
        }
        if (chunks.isEmpty()) {
            call.reject("Não há texto para narrar nesta parte do livro.", "INVALID_QUEUE");
            return;
        }

        int startIndex = call.getInt("startIndex", 0);
        int startChar = call.getInt("startChar", 0);
        Double rate = call.getDouble("rate", 1.0);
        Double lease = call.getDouble("leaseMs", 0.0);
        long leaseMs = lease == null ? 0 : Math.min(MAX_LEASE_MS, Math.max(0, lease.longValue()));
        if (leaseMs <= 0) {
            call.reject("Conecte-se para validar seu acesso.", "ACCESS_EXPIRED");
            return;
        }

        NarrationSession.begin(
            sessionId,
            call.getString("title", "Acervo Play"),
            call.getString("voice", ""),
            rate == null ? 1f : rate.floatValue(),
            chunks,
            startIndex,
            startChar,
            Boolean.TRUE.equals(call.getBoolean("done", false)),
            leaseMs);

        try {
            Intent intent = new Intent(getContext(), NarrationPlaybackService.class)
                .setAction(NarrationPlaybackService.ACTION_PLAY);
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException error) {
            NarrationSession.end(NarrationSession.ERROR, "Não foi possível iniciar a narração.");
            call.reject("Não foi possível iniciar a narração.", "START_FAILED", error);
        }
    }

    @PluginMethod
    public void append(PluginCall call) {
        String sessionId = call.getString("sessionId", "");
        List<NarrationSession.Chunk> chunks;
        try {
            chunks = readChunks(call.getArray("chunks"));
        } catch (IllegalArgumentException | JSONException error) {
            call.reject("Parte do livro inválida para narração.", "INVALID_QUEUE");
            return;
        }
        boolean accepted = NarrationSession.append(
            sessionId == null ? "" : sessionId, chunks, Boolean.TRUE.equals(call.getBoolean("done", false)));
        if (accepted && NarrationSession.BUFFERING.equals(NarrationSession.status())) {
            dispatch(NarrationPlaybackService.ACTION_CONTINUE);
        }
        JSObject result = new JSObject();
        result.put("accepted", accepted);
        call.resolve(result);
    }

    @PluginMethod
    public void pause(PluginCall call) {
        command(call, NarrationPlaybackService.ACTION_PAUSE);
    }

    @PluginMethod
    public void resume(PluginCall call) {
        command(call, NarrationPlaybackService.ACTION_RESUME);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        command(call, NarrationPlaybackService.ACTION_STOP);
    }

    @PluginMethod
    public void state(PluginCall call) {
        call.resolve(NarrationSession.snapshot());
    }

    private void command(PluginCall call, String action) {
        String sessionId = call.getString("sessionId", "");
        // Late commands from an older reader screen never control a newer session.
        if (!NarrationSession.matches(sessionId) || NarrationSession.isTerminal(NarrationSession.status())) {
            call.resolve();
            return;
        }
        if (dispatch(action)) call.resolve();
        else call.reject("Não foi possível enviar o comando à narração.", "COMMAND_FAILED");
    }

    private boolean dispatch(String action) {
        try {
            getContext().startService(new Intent(getContext(), NarrationPlaybackService.class).setAction(action));
            return true;
        } catch (RuntimeException error) {
            return false;
        }
    }

    private static List<NarrationSession.Chunk> readChunks(JSArray array) throws JSONException {
        if (array == null || array.length() > MAX_CHUNKS_PER_CALL) throw new IllegalArgumentException("chunks");
        List<NarrationSession.Chunk> chunks = new ArrayList<>(array.length());
        for (int i = 0; i < array.length(); i++) {
            JSONObject item = array.getJSONObject(i);
            int page = item.getInt("page");
            int chunk = item.getInt("chunk");
            String text = item.getString("text");
            if (page < 1 || chunk < 0 || text.trim().isEmpty() || text.length() > MAX_CHUNK_LENGTH) {
                throw new IllegalArgumentException("chunk");
            }
            chunks.add(new NarrationSession.Chunk(page, chunk, text));
        }
        return chunks;
    }

    @Override
    protected void handleOnDestroy() {
        NarrationSession.clearListener(listener);
        if (voicesEngine != null) {
            voicesEngine.shutdown();
            voicesEngine = null;
        }
        super.handleOnDestroy();
    }
}
