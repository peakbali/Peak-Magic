package com.peakbali.peakmagic;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

/** Starts Google Play Games with the app: it signs the player in by itself. */
public class PeakMagicApp extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        PlayGamesSdk.initialize(this);
    }
}
