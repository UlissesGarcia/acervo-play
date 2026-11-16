package com.ulissesgarcia.acervoplay;

import android.os.SystemClock;

import com.getcapacitor.JSObject;

import java.util.ArrayList;
import java.util.List;

/**
 * In-process narration queue shared by the Capacitor plugin and the playback service.
 * Native code owns the position, so playback continues while the WebView is suspended.
 */
final class NarrationSession {

    static final class Chunk {
        final int page;
        final int chunk;
        final String text;

        Chunk(int page, int chunk, String text) {
            this.page = page;
            this.chunk = chunk;
            this.text = text;
        }
    }

    interface Listener {
        void onState(JSObject state);
    }

    static final String PLAYING = "playing";
    static final String PAUSED = "paused";
    static final String BUFFERING = "buffering";
    static final String STOPPED = "stopped";
    static final String COMPLETED = "completed";
    static final String EXPIRED = "expired";
    static final String ERROR = "error";

    private static final Object LOCK = new Object();
    private static final List<Chunk> chunks = new ArrayList<>();

    private static String sessionId = "";
    private static String title = "Acervo Play";
    private static String voice = "";
    private static float rate = 1f;
    private static boolean complete = true;
    private static int index = 0;
    private static int charOffset = 0;
    private static long leaseEndsAt = 0;
    private static String status = STOPPED;
    private static String message = "";
    private static long sequence = 0;
    private static Listener listener;

    private NarrationSession() {}

    static void setListener(Listener value) {
        synchronized (LOCK) {
            listener = value;
        }
    }

    static void clearListener(Listener value) {
        synchronized (LOCK) {
            if (listener == value) listener = null;
        }
    }

    static void begin(
        String id,
        String bookTitle,
        String voiceId,
        float speechRate,
        List<Chunk> items,
        int startIndex,
        int startChar,
        boolean done,
        long leaseMs
    ) {
        synchronized (LOCK) {
            sessionId = id;
            title = bookTitle == null || bookTitle.trim().isEmpty() ? "Acervo Play" : bookTitle;
            voice = voiceId == null ? "" : voiceId;
            rate = Math.max(0.5f, Math.min(3f, speechRate));
            chunks.clear();
            chunks.addAll(items);
            complete = done;
            index = Math.max(0, Math.min(startIndex, chunks.size() - 1));
            Chunk first = chunks.get(index);
            charOffset = Math.max(0, Math.min(startChar, first.text.length() - 1));
            // Monotonic clock: changing the device date cannot extend the access lease.
            leaseEndsAt = SystemClock.elapsedRealtime() + leaseMs;
            status = PLAYING;
            message = "";
        }
    }

    static boolean append(String id, List<Chunk> items, boolean done) {
        synchronized (LOCK) {
            if (!id.equals(sessionId) || isTerminal(status)) return false;
            chunks.addAll(items);
            if (done) complete = true;
            return true;
        }
    }

    static boolean matches(String id) {
        synchronized (LOCK) {
            return id != null && id.equals(sessionId);
        }
    }

    static String sessionId() {
        synchronized (LOCK) {
            return sessionId;
        }
    }

    static Chunk current() {
        synchronized (LOCK) {
            return index < chunks.size() ? chunks.get(index) : null;
        }
    }

    static int charOffset() {
        synchronized (LOCK) {
            return charOffset;
        }
    }

    static void setChar(String id, int value) {
        synchronized (LOCK) {
            if (!id.equals(sessionId) || index >= chunks.size()) return;
            charOffset = Math.max(0, Math.min(value, chunks.get(index).text.length() - 1));
        }
    }

    static void advance(String id) {
        synchronized (LOCK) {
            if (!id.equals(sessionId)) return;
            index++;
            charOffset = 0;
        }
    }

    static boolean isComplete() {
        synchronized (LOCK) {
            return complete;
        }
    }

    static boolean leaseValid() {
        synchronized (LOCK) {
            return SystemClock.elapsedRealtime() < leaseEndsAt;
        }
    }

    static String status() {
        synchronized (LOCK) {
            return status;
        }
    }

    static String title() {
        synchronized (LOCK) {
            return title;
        }
    }

    static String voice() {
        synchronized (LOCK) {
            return voice;
        }
    }

    static float rate() {
        synchronized (LOCK) {
            return rate;
        }
    }

    static boolean isTerminal(String value) {
        return STOPPED.equals(value) || COMPLETED.equals(value) || EXPIRED.equals(value) || ERROR.equals(value);
    }

    /** Ends the session and drops the book text held in memory. */
    static void end(String nextStatus, String reason) {
        synchronized (LOCK) {
            status = nextStatus;
            message = reason == null ? "" : reason;
            Chunk last = index < chunks.size() ? chunks.get(index) : (chunks.isEmpty() ? null : chunks.get(chunks.size() - 1));
            chunks.clear();
            if (last != null) chunks.add(last);
            index = last == null ? 0 : Math.min(index, 0);
            complete = true;
        }
        publish();
    }

    static void setStatus(String nextStatus) {
        synchronized (LOCK) {
            status = nextStatus;
            message = "";
        }
        publish();
    }

    static JSObject snapshot() {
        synchronized (LOCK) {
            return snapshotLocked();
        }
    }

    private static JSObject snapshotLocked() {
        JSObject state = new JSObject();
        Chunk chunk = index < chunks.size()
            ? chunks.get(index)
            : (chunks.isEmpty() ? null : chunks.get(chunks.size() - 1));
        state.put("sessionId", sessionId);
        state.put("status", status);
        state.put("sequence", sequence);
        state.put("page", chunk == null ? 0 : chunk.page);
        state.put("chunk", chunk == null ? 0 : chunk.chunk);
        state.put("char", index < chunks.size() ? charOffset : 0);
        state.put("message", message);
        return state;
    }

    static void publish() {
        JSObject state;
        Listener target;
        synchronized (LOCK) {
            sequence++;
            state = snapshotLocked();
            target = listener;
        }
        if (target != null) target.onState(state);
    }
}
