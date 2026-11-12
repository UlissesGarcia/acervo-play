
package com.ulissesgarcia.acervoplay;

import android.content.Intent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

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
            status -> ttsReady = status == TextToSpeech.SUCCESS
        );
    }

    @PluginMethod
    public void capabilities(PluginCall call) {
        JSObject result = new JSObject();
        result.put("version", 1);
        result.put("localVoices", ttsReady);
        result.put("backgroundAudio", true);
        result.put("ownsQueue", true);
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
            call.reject("Não há texto para narrar.");
            return;
        }

        try {
            Intent intent = new Intent(
                getContext(),
                NarrationPlaybackService.class
            );

            intent.setAction(NarrationPlaybackService.ACTION_PLAY);
            intent.putExtra(NarrationPlaybackService.EXTRA_TEXT, text);
            intent.putExtra(NarrationPlaybackService.EXTRA_TITLE, title);
            intent.putExtra(
                NarrationPlaybackService.EXTRA_VOICE,
                call.getData().optString("voice", "")
            );
            intent.putExtra(
                NarrationPlaybackService.EXTRA_RATE,
                (float) call.getData().optDouble("rate", 1.0)
            );

            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();

        } catch (Exception error) {
            call.reject("Não foi possível iniciar a narração.", error);
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        dispatchCommand(call, NarrationPlaybackService.ACTION_PAUSE);
    }

    @PluginMethod
    public void resume(PluginCall call) {
        dispatchCommand(call, NarrationPlaybackService.ACTION_RESUME);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        dispatchCommand(call, NarrationPlaybackService.ACTION_STOP);
    }

    private void dispatchCommand(PluginCall call, String action) {
        try {
            Intent intent = new Intent(
                getContext(),
                NarrationPlaybackService.class
            );

            intent.setAction(action);
            getContext().startService(intent);
            call.resolve();

        } catch (Exception error) {
            call.reject("Não foi possível enviar o comando à narração.", error);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (textToSpeech != null) {
            textToSpeech.shutdown();
            textToSpeech = null;
        }
        super.handleOnDestroy();
    }
        }
