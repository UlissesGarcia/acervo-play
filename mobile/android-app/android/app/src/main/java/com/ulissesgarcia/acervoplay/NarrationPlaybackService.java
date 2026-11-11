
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
import androidx.core.app.NotificationCompat;

import java.util.Locale;

public class NarrationPlaybackService extends Service
        implements TextToSpeech.OnInitListener {

    public static final String ACTION_PLAY = "ACERVO_PLAY";
    public static final String ACTION_PAUSE = "ACERVO_PAUSE";
    public static final String ACTION_STOP = "ACERVO_STOP";

    public static final String EXTRA_TEXT = "text";
    public static final String EXTRA_TITLE = "title";

    private static final String CHANNEL_ID = "acervo_narration";
    private static final int NOTIFICATION_ID = 1001;

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean pendingPlay = false;

    private String pendingText = "";
    private String bookTitle = "Leitura em andamento";

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        tts = new TextToSpeech(this, this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();

        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            return START_NOT_STICKY;
        }

        if (ACTION_PAUSE.equals(action)) {
            if (tts != null) {
                tts.stop();
            }
            pendingPlay = false;
            return START_NOT_STICKY;
        }

        if (ACTION_PLAY.equals(action)) {
            pendingText = intent.getStringExtra(EXTRA_TEXT);
            bookTitle = intent.getStringExtra(EXTRA_TITLE);

            if (pendingText == null || pendingText.trim().isEmpty()) {
                stopSelf();
                return START_NOT_STICKY;
            }

            startPlaybackForeground();

            pendingPlay = true;

            if (ready) {
                speakPendingText();
            }
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS || tts == null) {
            ready = false;
            return;
        }

        int languageResult = tts.setLanguage(
            new Locale("pt", "BR")
        );

        ready = languageResult != TextToSpeech.LANG_MISSING_DATA
            && languageResult != TextToSpeech.LANG_NOT_SUPPORTED;

        tts.setOnUtteranceProgressListener(
            new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                }

                @Override
                public void onDone(String utteranceId) {
                }

                @Override
                public void onError(String utteranceId) {
                }
            }
        );

        if (ready && pendingPlay) {
            speakPendingText();
        }
    }

    private void speakPendingText() {
        if (!ready || tts == null || !pendingPlay) {
            return;
        }

        pendingPlay = false;

        tts.speak(
            pendingText,
            TextToSpeech.QUEUE_FLUSH,
            null,
            "acervo_narration_chunk"
        );
    }

    private void startPlaybackForeground() {
        Notification notification = new Notification.Builder(
            this,
            CHANNEL_ID
        )
            .setContentTitle("Acervo Play")
            .setContentText(bookTitle)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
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
        pendingPlay = false;

        if (tts != null) {
            tts.stop();
        }

        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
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
