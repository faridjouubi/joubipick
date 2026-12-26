package com.joubipick.app;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        setTheme(R.style.AppTheme_NoActionBar);
        try {
            registerPlugin(JoubiPickFolderPlugin.class);
        } catch (Throwable ignored) {
            // Keep activity launch resilient even if plugin registration fails
        }
        super.onCreate(savedInstanceState);
    }
}
