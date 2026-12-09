package com.ulissesgarcia.acervoplay;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeNarrationPlugin.class);
        registerPlugin(ImmersiveModePlugin.class);
        registerPlugin(NativePushPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
