package com.ulissesgarcia.acervoplay;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import java.util.Locale;
import java.util.Set;

/**
 * Foreground media service that speaks the native-owned queue with the device's own voices.
 * It keeps reading across pages with the screen locked; all TTS work runs on the main thread.
 */
public class NarrationPlaybackService extends Service
        implements TextToSpeech.OnInitListener, AudioManager.OnAudioFocusChangeListener {

    public static final String ACTION_PLAY = "com.ulissesgarcia.acervoplay.narration.PLAY";
    public static final String ACTION_PAUSE = "com.ulissesgarcia.acervoplay.narration.PAUSE";
    public static final String ACTION_RESUME = "com.ulissesgarcia.acervoplay.narration.RESUME";
    public static final String ACTION_STOP = "com.ulissesgarcia.acervoplay.narration.STOP";
    public static final String ACTION_CONTINUE = "com.ulissesgarcia.acervoplay.narration.CONTINUE";

    private static final String CHANNEL_ID = "acervo_narration";
    private static final int NOTIFICATION_ID = 1001;
    private static final long WAKE_LOCK_TIMEOUT_MS = 4L * 60L * 60L * 1000L;

    private static final String VOICE_ERROR = "Não foi possível usar esta voz. Escolha outra voz do aparelho.";
    private static final String ENGINE_ERROR =
        "A voz do aparelho não está disponível. Verifique \"Saída de texto para fala\" nas configurações do Android.";

    private final Handler main = new Handler(Looper.getMainLooper());

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean initFailed = false;
    private String appliedVoice = null;

    private MediaSessionCompat mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private boolean hasFocus = false;
    private boolean pausedByFocus = false;
    private boolean noisyRegistered = false;
    private PowerManager.WakeLock wakeLock;
    private boolean foregroundStarted = false;
    private int lastStartId = 0;

    // Identifies the utterance whose callbacks may still move the queue.
    private int utteranceCounter = 0;
    private String currentUtterance = null;
    private String currentSession = null;
    private int utteranceBase = 0;

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                pausedByFocus = false;
                pausePlayback();
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (power != null) {
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AcervoPlay:narration");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSessionCompat(this, "AcervoPlayNarration");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                resumePlayback();
            }

            @Override
            public void onPause() {
                pausedByFocus = false;
                pausePlayback();
            }

            @Override
            public void onStop() {
                endPlayback(NarrationSession.STOPPED, "");
            }
        });

        tts = new TextToSpeech(this, this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        lastStartId = startId;
        String action = intent == null ? null : intent.getAction();

        if (ACTION_PLAY.equals(action)) {
            // startForegroundService requires startForeground before any other work.
            if (!startPlaybackForeground()) return START_NOT_STICKY;
            startQueue();
        } else if (ACTION_PAUSE.equals(action)) {
            pausedByFocus = false;
            pausePlayback();
        } else if (ACTION_RESUME.equals(action)) {
            resumePlayback();
        } else if (ACTION_CONTINUE.equals(action)) {
            if (NarrationSession.BUFFERING.equals(NarrationSession.status())) {
                NarrationSession.setStatus(NarrationSession.PLAYING);
                speakCurrent();
            }
        } else {
            endPlayback(NarrationSession.STOPPED, "");
        }

        if (!foregroundStarted && !NarrationSession.PLAYING.equals(NarrationSession.status())) {
            stopSelfResult(lastStartId);
        }
        return START_NOT_STICKY;
    }

    private void startQueue() {
        cancelUtterance();
        pausedByFocus = false;
        mediaSession.setActive(true);
        updateMetadata();

        if (!requestFocus()) {
            endPlayback(NarrationSession.ERROR, "Outro aplicativo está usando o áudio do aparelho. Tente novamente.");
            return;
        }
        registerNoisy();
        updatePlaybackState();
        updateNotification();

        if (initFailed) {
            endPlayback(NarrationSession.ERROR, ENGINE_ERROR);
        } else if (ready) {
            speakCurrent();
        }
        // Otherwise onInit starts the queue.
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS || tts == null) {
            ready = false;
            initFailed = true;
            if (NarrationSession.PLAYING.equals(NarrationSession.status())) {
                endPlayback(NarrationSession.ERROR, ENGINE_ERROR);
            }
            return;
        }

        ready = true;
        tts.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build());

        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String utteranceId) {}

            @Override
            public void onRangeStart(String utteranceId, int start, int end, int frame) {
                main.post(() -> {
                    if (!isCurrent(utteranceId)) return;
                    NarrationSession.setChar(currentSession, utteranceBase + start);
                    NarrationSession.publish();
                });
            }

            @Override
            public void onDone(String utteranceId) {
                main.post(() -> {
                    if (!isCurrent(utteranceId)) return;
                    String session = currentSession;
                    currentUtterance = null;
                    if (!NarrationSession.PLAYING.equals(NarrationSession.status())) return;
                    NarrationSession.advance(session);
                    speakCurrent();
                });
            }

            @Override
            public void onError(String utteranceId) {
                main.post(() -> {
                    if (isCurrent(utteranceId)) endPlayback(NarrationSession.ERROR, VOICE_ERROR);
                });
            }

            @Override
            public void onError(String utteranceId, int errorCode) {
                onError(utteranceId);
            }
        });

        if (NarrationSession.PLAYING.equals(NarrationSession.status()) && foregroundStarted) {
            speakCurrent();
        }
    }

    private boolean isCurrent(String utteranceId) {
        return utteranceId != null
            && utteranceId.equals(currentUtterance)
            && NarrationSession.matches(currentSession);
    }

    private void cancelUtterance() {
        currentUtterance = null;
        currentSession = null;
        utteranceCounter++;
        if (tts != null && ready) tts.stop();
    }

    private void speakCurrent() {
        if (!ready || tts == null || !NarrationSession.PLAYING.equals(NarrationSession.status())) return;

        if (!NarrationSession.leaseValid()) {
            endPlayback(NarrationSession.EXPIRED, "Abra o Acervo Play conectado à internet para validar seu acesso.");
            return;
        }

        NarrationSession.Chunk chunk = NarrationSession.current();
        if (chunk == null) {
            if (NarrationSession.isComplete()) {
                endPlayback(NarrationSession.COMPLETED, "");
            } else {
                // The reader is still preparing the next pages.
                currentUtterance = null;
                NarrationSession.setStatus(NarrationSession.BUFFERING);
                updatePlaybackState();
            }
            return;
        }

        applyVoice();

        int offset = Math.max(0, Math.min(NarrationSession.charOffset(), chunk.text.length() - 1));
        String session = NarrationSession.sessionId();
        String utteranceId = "acervo-" + (++utteranceCounter);
        currentUtterance = utteranceId;
        currentSession = session;
        utteranceBase = offset;

        acquireWake();
        int result = tts.speak(chunk.text.substring(offset), TextToSpeech.QUEUE_FLUSH, new Bundle(), utteranceId);
        if (result == TextToSpeech.ERROR) {
            endPlayback(NarrationSession.ERROR, VOICE_ERROR);
            return;
        }
        NarrationSession.publish();
    }

    private void applyVoice() {
        tts.setSpeechRate(NarrationSession.rate());
        String wanted = NarrationSession.voice();
        if (wanted.equals(appliedVoice)) return;
        appliedVoice = wanted;

        if (!wanted.isEmpty()) {
            Set<Voice> voices = tts.getVoices();
            if (voices != null) {
                for (Voice voice : voices) {
                    if (voice.getName().equals(wanted)) {
                        tts.setVoice(voice);
                        return;
                    }
                }
            }
        }

        int result = tts.setLanguage(new Locale("pt", "BR"));
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            tts.setLanguage(new Locale("pt"));
        }
    }

    private void pausePlayback() {
        String status = NarrationSession.status();
        if (!NarrationSession.PLAYING.equals(status) && !NarrationSession.BUFFERING.equals(status)) return;
        cancelUtterance();
        NarrationSession.setStatus(NarrationSession.PAUSED);
        releaseWake();
        updatePlaybackState();
        updateNotification();
    }

    private void resumePlayback() {
        if (!NarrationSession.PAUSED.equals(NarrationSession.status())) return;
        pausedByFocus = false;
        if (!requestFocus()) return;
        registerNoisy();
        NarrationSession.setStatus(NarrationSession.PLAYING);
        updatePlaybackState();
        updateNotification();
        speakCurrent();
    }

    private void endPlayback(String status, String message) {
        cancelUtterance();
        if (!NarrationSession.isTerminal(NarrationSession.status())) {
            NarrationSession.end(status, message);
        }
        releaseWake();
        abandonFocus();
        unregisterNoisy();
        updatePlaybackState();
        if (mediaSession != null) mediaSession.setActive(false);
        if (foregroundStarted) {
            stopForeground(Service.STOP_FOREGROUND_REMOVE);
            foregroundStarted = false;
        }
        stopSelfResult(lastStartId);
    }

    @Override
    public void onAudioFocusChange(int change) {
        main.post(() -> {
            if (change == AudioManager.AUDIOFOCUS_LOSS) {
                hasFocus = false;
                pausedByFocus = false;
                pausePlayback();
            } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                boolean wasPlaying = NarrationSession.PLAYING.equals(NarrationSession.status());
                pausePlayback();
                pausedByFocus = wasPlaying;
            } else if (change == AudioManager.AUDIOFOCUS_GAIN) {
                hasFocus = true;
                if (pausedByFocus) resumePlayback();
            }
        });
    }

    private boolean requestFocus() {
        if (hasFocus) return true;
        if (audioManager == null) return true;
        int result;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build())
                .setOnAudioFocusChangeListener(this, main)
                .setWillPauseWhenDucked(true)
                .build();
            result = audioManager.requestAudioFocus(focusRequest);
        } else {
            result = audioManager.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        hasFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        return hasFocus;
    }

    private void abandonFocus() {
        if (audioManager == null || !hasFocus) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
            audioManager.abandonAudioFocusRequest(focusRequest);
        } else {
            audioManager.abandonAudioFocus(this);
        }
        hasFocus = false;
    }

    private void registerNoisy() {
        if (noisyRegistered) return;
        ContextCompat.registerReceiver(
            this,
            noisyReceiver,
            new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        noisyRegistered = true;
    }

    private void unregisterNoisy() {
        if (!noisyRegistered) return;
        try {
            unregisterReceiver(noisyReceiver);
        } catch (IllegalArgumentException ignored) {
            // Already unregistered.
        }
        noisyRegistered = false;
    }

    private void acquireWake() {
        if (wakeLock != null) wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
    }

    private void releaseWake() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    }

    private void updateMetadata() {
        if (mediaSession == null) return;
        mediaSession.setMetadata(new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, NarrationSession.title())
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, "Acervo Play")
            .build());
    }

    private void updatePlaybackState() {
        if (mediaSession == null) return;
        String status = NarrationSession.status();
        int state = NarrationSession.PLAYING.equals(status)
            ? PlaybackStateCompat.STATE_PLAYING
            : NarrationSession.BUFFERING.equals(status)
                ? PlaybackStateCompat.STATE_BUFFERING
                : NarrationSession.PAUSED.equals(status)
                    ? PlaybackStateCompat.STATE_PAUSED
                    : PlaybackStateCompat.STATE_STOPPED;
        mediaSession.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_STOP)
            .setState(state, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
    }

    private PendingIntent serviceIntent(String action, int requestCode) {
        Intent intent = new Intent(this, NarrationPlaybackService.class).setAction(action);
        return PendingIntent.getService(
            this, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent openAppIntent() {
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch == null) return null;
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        boolean paused = NarrationSession.PAUSED.equals(NarrationSession.status());
        NotificationCompat.Action toggle = paused
            ? new NotificationCompat.Action(android.R.drawable.ic_media_play, "Continuar", serviceIntent(ACTION_RESUME, 1))
            : new NotificationCompat.Action(android.R.drawable.ic_media_pause, "Pausar", serviceIntent(ACTION_PAUSE, 1));
        NotificationCompat.Action stop =
            new NotificationCompat.Action(android.R.drawable.ic_menu_close_clear_cancel, "Parar", serviceIntent(ACTION_STOP, 2));

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(NarrationSession.title())
            .setContentText(paused ? "Narração pausada · Acervo Play" : "Ouvindo no Acervo Play")
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(openAppIntent())
            .setDeleteIntent(serviceIntent(ACTION_STOP, 3))
            .setOngoing(!paused)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .addAction(toggle)
            .addAction(stop)
            .setStyle(new MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1))
            .build();
    }

    private boolean startPlaybackForeground() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, buildNotification());
            }
            foregroundStarted = true;
            return true;
        } catch (RuntimeException error) {
            // Android may refuse a foreground service when the app is not visible.
            endPlayback(NarrationSession.ERROR, "O Android não permitiu iniciar a narração agora. Abra o livro e toque em Ouvir.");
            return false;
        }
    }

    // Media-session playback notifications are exempt from POST_NOTIFICATIONS on Android 13+,
    // and narration keeps playing even when notifications are disabled.
    @SuppressLint("NotificationPermission")
    private void updateNotification() {
        if (!foregroundStarted) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.notify(NOTIFICATION_ID, buildNotification());
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, "Narração dos livros", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Controles da leitura em voz alta do Acervo Play");
        channel.setShowBadge(false);
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Keep reading when the app is swiped away; the notification offers Stop.
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (!NarrationSession.isTerminal(NarrationSession.status())) {
            NarrationSession.end(NarrationSession.STOPPED, "");
        }
        currentUtterance = null;
        releaseWake();
        abandonFocus();
        unregisterNoisy();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
