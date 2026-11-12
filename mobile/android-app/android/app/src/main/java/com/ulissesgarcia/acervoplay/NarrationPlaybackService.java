
package com.ulissesgarcia.acervoplay;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import androidx.core.app.NotificationCompat;

import java.util.ArrayDeque;
import java.util.Locale;
import java.util.Queue;

public class NarrationPlaybackService extends Service
        implements TextToSpeech.OnInitListener {

    public static final String ACTION_PLAY = "ACERVO_PLAY";
    public static final String ACTION_PAUSE = "ACERVO_PAUSE";
    public static final String ACTION_RESUME = "ACERVO_RESUME";
    public static final String ACTION_STOP = "ACERVO_STOP";

    public static final String EXTRA_TEXT = "text";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_VOICE = "voice";
    public static final String EXTRA_RATE = "rate";

    private static final String CHANNEL_ID = "acervo_narration";
    private static final int NOTIFICATION_ID = 1001;

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean paused = false;
    private boolean foregroundStarted = false;
    private boolean playbackRequested = false;

    private final Queue<String> chunks = new ArrayDeque<>();
    private String currentChunk = null;

    private String bookTitle = "Leitura em andamento";
    private String voiceName = "";
    private float speechRate = 1.0f;
    private int utteranceCounter = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        tts = new TextToSpeech(this, this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopPlayback();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();

        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            return START_NOT_STICKY;
        }

        if (ACTION_PAUSE.equals(action)) {
            pausePlayback();
            return START_NOT_STICKY;
        }

        if (ACTION_RESUME.equals(action)) {
            resumePlayback();
            return START_NOT_STICKY;
        }

        if (ACTION_PLAY.equals(action)) {
            String text = intent.getStringExtra(EXTRA_TEXT);

            if (text == null || text.trim().isEmpty()) {
                stopPlayback();
                return START_NOT_STICKY;
            }

            chunks.clear();
            currentChunk = null;
            splitIntoChunks(text);

            bookTitle = intent.getStringExtra(EXTRA_TITLE);
            if (bookTitle == null || bookTitle.trim().isEmpty()) {
                bookTitle = "Leitura em andamento";
            }

            voiceName = intent.getStringExtra(EXTRA_VOICE);
            if (voiceName == null) voiceName = "";

            speechRate = intent.getFloatExtra(EXTRA_RATE, 1.0f);
            speechRate = Math.max(0.5f, Math.min(2.0f, speechRate));

            paused = false;
            playbackRequested = true;

            startPlaybackForeground();

            if (ready) {
                applyVoiceSettings();
                speakNextChunk();
            }
        }

        return START_NOT_STICKY;
    }

    private void splitIntoChunks(String text) {
        int maxLength = 700;
        int start = 0;

        while (start < text.length()) {
            int end = Math.min(start + maxLength, text.length());

            if (end < text.length()) {
                int sentenceEnd = text.lastIndexOf('.', end);
                int questionEnd = text.lastIndexOf('?', end);
                int exclamationEnd = text.lastIndexOf('!', end);

                int boundary = Math.max(
                    sentenceEnd,
                    Math.max(questionEnd, exclamationEnd)
                );

                if (boundary > start + 120) {
                    end = boundary + 1;
                }
            }

            String chunk = text.substring(start, end).trim();

            if (!chunk.isEmpty()) {
                chunks.offer(chunk);
            }

            start = end;
        }
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS || tts == null) {
            ready = false;
            stopPlayback();
            return;
        }

        int result = tts.setLanguage(new Locale("pt", "BR"));

        ready = result != TextToSpeech.LANG_MISSING_DATA
            && result != TextToSpeech.LANG_NOT_SUPPORTED;

        if (!ready) {
            stopPlayback();
            return;
        }

        tts.setOnUtteranceProgressListener(
            new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                }

                @Override
                public void onDone(String utteranceId) {
                    if (!paused && playbackRequested) {
                        currentChunk = null;
                        speakNextChunk();
                    }
                }

                @Override
                public void onError(String utteranceId) {
                    stopPlayback();
                }
            }
        );

        applyVoiceSettings();

        if (playbackRequested && !paused) {
            speakNextChunk();
        }
    }

    private void applyVoiceSettings() {
        if (tts == null) return;

        tts.setSpeechRate(speechRate);

        if (!voiceName.isEmpty()) {
            for (Voice voice : tts.getVoices()) {
                if (voice.getName().equals(voiceName)) {
                    tts.setVoice(voice);
                    return;
                }
            }
        }
    }

    private void speakNextChunk() {
        if (!ready || tts == null || paused || !playbackRequested) {
            return;
        }

        if (currentChunk == null) {
            currentChunk = chunks.poll();
        }

        if (currentChunk == null) {
            stopPlayback();
            return;
        }

        String utteranceId = "acervo_" + (++utteranceCounter);

        tts.speak(
            currentChunk,
            TextToSpeech.QUEUE_FLUSH,
            null,
            utteranceId
        );
    }

    private void pausePlayback() {
        if (!playbackRequested || paused) return;

        paused = true;

        if (tts != null) {
            tts.stop();
        }
    }

    private void resumePlayback() {
        if (!paused || !playbackRequested) return;

        paused = false;

        if (ready) {
            speakNextChunk();
        }
    }

    private void startPlaybackForeground() {
        Notification notification = new NotificationCompat.Builder(
            this,
            CHANNEL_ID
        )
            .setContentTitle("Acervo Play")
            .setContentText(bookTitle)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        foregroundStarted = true;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Narração do Acervo Play",
                NotificationManager.IMPORTANCE_LOW
            );

            NotificationManager manager =
                getSystemService(NotificationManager.class);

            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void stopPlayback() {
        paused = false;
        playbackRequested = false;
        currentChunk = null;
        chunks.clear();

        if (tts != null) {
            tts.stop();
        }

        if (foregroundStarted) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            foregroundStarted = false;
        }

        stopSelf();
    }

    @Override
    public void onDestroy() {
        playbackRequested = false;

        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }

        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
                        }
