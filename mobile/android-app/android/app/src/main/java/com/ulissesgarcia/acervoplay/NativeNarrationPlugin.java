
package com.ulissesgarcia.acervoplay;

import android.content.Intent;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "NativeNarration")
public class NativeNarrationPlugin extends Plugin {

    private TextToSpeech textToSpeech;
    private volatile boolean ttsReady = false;

    @Override
    public void load() {
        textToSpeech = new TextToSpeech(
            getContext(),
            status -> {
                ttsReady = status == TextToSpeech.SUCCESS;
            }
        );
    }

    @PluginMethod
    public void capabilities(PluginCall call) {
        JSObject result = new JSObject();

        result.put("version", 1);
        result.put("localVoices", ttsReady);
        result.put("backgroundAudio", false);
        result.put("ownsQueue", false);

        call.resolve(result);
    }

    @PluginMethod
    public void voices(PluginCall call) {
        if (!ttsReady || textToSpeech == null) {
            call.reject("O mecanismo de voz do Android ainda não está pronto.");
            return;
        }

        Set<Voice> availableVoices = textToSpeech.getVoices();
        JSArray result = new JSArray();

        if (availableVoices != null) {
            for (Voice voice : availableVoices) {
                JSObject item = new JSObject();
                Locale locale = voice.getLocale();

                item.put("id", voice.getName());
                item.put("name", voice.getName());
                item.put("lang", locale.toLanguageTag());
                item.put("local", !voice.isNetworkConnectionRequired());

                result.put(item);
            }
        }

        JSObject response = new JSObject();
        response.put("voices", result);

        call.resolve(response);
    }

    @PluginMethod
    public void start(PluginCall call) {
        String text = call.getString("text");
        String title = call.getString("title", "Acervo Play");

        if (text == null || text.trim().isEmpty()) {
            call.reject("O texto da narração está vazio.");
            return;
        }

        Intent intent = new Intent(
            getContext(),
            NarrationPlaybackService.class
        );

        intent.setAction(NarrationPlaybackService.ACTION_PLAY);
        intent.putExtra(NarrationPlaybackService.EXTRA_TEXT, text);
        intent.putExtra(NarrationPlaybackService.EXTRA_TITLE, title);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(intent);
            } else {
                getContext().startService(intent);
            }

            call.resolve();
        } catch (Exception error) {
            call.reject("Não foi possível iniciar a narração.", error);
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        sendServiceAction(NarrationPlaybackService.ACTION_PAUSE, call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        sendServiceAction(NarrationPlaybackService.ACTION_STOP, call);
    }

    private void sendServiceAction(String action, PluginCall call) {
        Intent intent = new Intent(
            getContext(),
            NarrationPlaybackService.class
        );

        intent.setAction(action);

        try {
            getContext().startService(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Não foi possível controlar a narração.", error);
        }
    }
}
