package com.chennaiheatguard.app.ui.components

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette

private object LeafletAssetCache {
    @Volatile
    private var cachedHtml: String? = null

    fun loadInlinedMapHtml(context: Context): String {
        cachedHtml?.let { return it }
        synchronized(this) {
            cachedHtml?.let { return it }
            val assets = context.assets
            val template = assets.open("leaflet/heatguard_map.html").bufferedReader().use { it.readText() }
            val css = assets.open("leaflet/leaflet.css").bufferedReader().use { it.readText() }
            val js = assets.open("leaflet/leaflet.js").bufferedReader().use { it.readText() }
            val built = template
                .replace("/*__LEAFLET_CSS__*/", css)
                .replace("/*__LEAFLET_JS__*/", js)
            cachedHtml = built
            return built
        }
    }
}

@SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
@Composable
fun LeafletMapView(
    mapStyle: String,
    jsRenderCall: String,
    flyToCommand: Triple<Double, Double, Int>? = null,
    preventParentScrollIntercept: Boolean = false,
    onZoneSelected: ((String) -> Unit)? = null,
    onRouteSelected: ((String) -> Unit)? = null,
    onMapTapped: ((Double, Double) -> Unit)? = null,
    previewFallbackLabel: String = "Interactive Leaflet Map (OpenStreetMap + Satellite)",
    modifier: Modifier = Modifier,
) {
    val palette = LocalBanyanPalette.current
    if (LocalInspectionMode.current) {
        Box(
            modifier = modifier
                .background(if (palette.isDark) Color(0xFF0E1D17) else Color(0xFFDFECE6)),
            contentAlignment = Alignment.Center,
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(16.dp),
            ) {
                Text(
                    text = previewFallbackLabel,
                    style = MaterialTheme.typography.titleMedium,
                    color = palette.primary,
                )
                Text(
                    text = "Live Street & Satellite tiles render on device",
                    style = MaterialTheme.typography.labelMedium,
                    color = palette.textMuted,
                )
            }
        }
        return
    }

    val latestZoneCb by rememberUpdatedState(onZoneSelected)
    val latestRouteCb by rememberUpdatedState(onRouteSelected)
    val latestTapCb by rememberUpdatedState(onMapTapped)
    val latestStyle by rememberUpdatedState(mapStyle)
    val latestJsCall by rememberUpdatedState(jsRenderCall)

    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var mapReady by remember { mutableStateOf(false) }

    val mainHandler = remember { Handler(Looper.getMainLooper()) }

    fun pushStateToWebView(wv: WebView?) {
        if (wv == null) return
        wv.evaluateJavascript("window.hgSetStyle && window.hgSetStyle('$latestStyle');", null)
        if (latestJsCall.isNotBlank()) {
            wv.evaluateJavascript(latestJsCall, null)
        }
    }

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            val inlinedHtml = LeafletAssetCache.loadInlinedMapHtml(ctx)
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.loadsImagesAutomatically = true
                settings.blockNetworkImage = false
                settings.blockNetworkLoads = false
                settings.cacheMode = WebSettings.LOAD_DEFAULT
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                settings.userAgentString =
                    "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
                setBackgroundColor(android.graphics.Color.parseColor("#DCEAE4"))

                if (preventParentScrollIntercept) {
                    setOnTouchListener { v, event ->
                        when (event.actionMasked) {
                            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                                v.parent?.requestDisallowInterceptTouchEvent(true)
                            }
                            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                                v.parent?.requestDisallowInterceptTouchEvent(false)
                            }
                        }
                        false
                    }
                }

                addJavascriptInterface(
                    object {
                        @JavascriptInterface
                        fun onMapReady() {
                            mainHandler.post {
                                mapReady = true
                                pushStateToWebView(webViewRef)
                            }
                        }

                        @JavascriptInterface
                        fun onZoneSelected(zoneId: String) {
                            mainHandler.post { latestZoneCb?.invoke(zoneId) }
                        }

                        @JavascriptInterface
                        fun onRouteSelected(routeId: String) {
                            mainHandler.post { latestRouteCb?.invoke(routeId) }
                        }

                        @JavascriptInterface
                        fun onMapTapped(lat: Double, lng: Double) {
                            mainHandler.post { latestTapCb?.invoke(lat, lng) }
                        }
                    },
                    "AndroidBridge",
                )

                webChromeClient = WebChromeClient()
                webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        mainHandler.post {
                            mapReady = true
                            pushStateToWebView(view)
                        }
                    }
                }

                loadDataWithBaseURL(
                    "https://chennaiheatguard.app/",
                    inlinedHtml,
                    "text/html",
                    "UTF-8",
                    null,
                )
                webViewRef = this
            }
        },
        update = { wv ->
            webViewRef = wv
        },
        onRelease = { wv ->
            wv.destroy()
        },
    )

    LaunchedEffect(mapReady, mapStyle) {
        if (mapReady) {
            webViewRef?.evaluateJavascript("window.hgSetStyle && window.hgSetStyle('$mapStyle');", null)
        }
    }

    LaunchedEffect(mapReady, jsRenderCall) {
        if (mapReady && jsRenderCall.isNotBlank()) {
            webViewRef?.evaluateJavascript(jsRenderCall, null)
        }
    }

    LaunchedEffect(mapReady, flyToCommand) {
        if (mapReady && flyToCommand != null) {
            val (lat, lng, zoom) = flyToCommand
            webViewRef?.evaluateJavascript("window.hgFlyTo && window.hgFlyTo($lat, $lng, $zoom);", null)
        }
    }
}
