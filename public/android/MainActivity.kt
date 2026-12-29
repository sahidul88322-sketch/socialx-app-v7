package com.socialx.app

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * Drop-in reference MainActivity configuration for wrapping SocialX in Android WebView.
 * Ensures the real Android Status Bar (time, network, 4G/5G, battery, charging icon)
 * is ALWAYS visible with a pure white background and black icons/text—matching Facebook—
 * and prevents the SocialX header from overlapping the Status Bar on any Android screen size.
 */
class MainActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // 1. Never hide the Status Bar (clear any fullscreen flags)
        window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)

        // 2. White Status Bar background & black icons/text
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.WHITE
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.WHITE

        // 3. Keep content BELOW the Status Bar (do not draw behind system bars)
        WindowCompat.setDecorFitsSystemWindows(window, true)

        val insetsController = WindowInsetsControllerCompat(window, window.decorView)
        insetsController.show(WindowInsetsCompat.Type.statusBars())
        insetsController.isAppearanceLightStatusBars = true // black icons & text
        insetsController.isAppearanceLightNavigationBars = true

        // setContentView(R.layout.activity_main)
        val rootView: View = findViewById(android.R.id.content)
        rootView.setBackgroundColor(Color.WHITE)

        // 4. Apply exact top system-bar inset padding for Android 15+ edge-to-edge devices
        ViewCompat.setOnApplyWindowInsetsListener(rootView) { view, windowInsets ->
            val systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            windowInsets
        }

        // Optional: ensure your WebView background stays clean white
        // val webView: WebView = findViewById(R.id.webView)
        // webView.setBackgroundColor(Color.WHITE)
    }
}
