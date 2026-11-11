
package com.ulissesgarcia.acervoplay;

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
                item.put(
                    "local",
                    !voice.isNetworkConnectionRequired()
                );

                result.put(item);
            }
        }

        JSObject response = new JSObject();
        response.put("voices", result);

        call.resolve(response);
    }
}
