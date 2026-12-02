package dev.andliu.blueberry;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // App-local plugins register before super.onCreate builds the bridge.
        registerPlugin(dev.andliu.blueberry.shield.BlueberryShieldPlugin.class);
        registerPlugin(dev.andliu.blueberry.widgets.BlueberryWidgetsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
