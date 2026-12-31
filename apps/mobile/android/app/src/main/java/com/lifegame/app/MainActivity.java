package com.lifegame.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.lifegame.app.updater.LifeGameUpdaterPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LifeGameUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
