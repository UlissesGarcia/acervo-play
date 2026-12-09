package com.ulissesgarcia.acervoplay;

import android.os.Bundle;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeNarrationPlugin.class);
        registerPlugin(ImmersiveModePlugin.class);
        registerPlugin(NativePushPlugin.class);
        super.onCreate(savedInstanceState);
        createPushChannel();
    }

    private void createPushChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel("acervo_updates", "Novidades do Acervo Play", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Avisos sobre novos livros e novidades importantes.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }
}
