package com.chennaiheatguard.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.chennaiheatguard.app.data.NotificationHelper
import com.chennaiheatguard.app.ui.HeatGuardApp
import com.chennaiheatguard.app.viewmodel.HeatGuardViewModel
import com.google.android.gms.common.api.ResolvableApiException
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.LocationSettingsRequest
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource

class MainActivity : ComponentActivity() {
    private val viewModel: HeatGuardViewModel by viewModels()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var activeLocationCallback: LocationCallback? = null

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val granted = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            ensureLocationEnabledThenFetch()
        } else {
            viewModel.onGpsLocationFailed(
                reasonEn = "Location permission was denied. Showing your selected Chennai ward instead.",
                reasonTa = "இருப்பிட அனுமதி மறுக்கப்பட்டது. தேர்ந்தெடுத்த சென்னை பகுதி காட்டப்படுகிறது.",
            )
        }
    }

    private val locationSettingsLauncher = registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            // Give Android 450ms for GPS/Wi-Fi location providers to initialize after enabling
            mainHandler.postDelayed({ fetchCurrentDeviceLocation() }, 450L)
        } else {
            viewModel.onGpsLocationFailed(
                reasonEn = "Device Location is OFF. Tap Location in Quick Settings to enable live GPS.",
                reasonTa = "மொபைலில் Location (GPS) முடக்கப்பட்டுள்ளது. Quick Settings-ல் Location ஐ இயக்கவும்.",
            )
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* Checked dynamically in AlertsScreen */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NotificationHelper.ensureChannel(this)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )

        setContent {
            HeatGuardApp(
                viewModel = viewModel,
                onRequestGpsLocation = ::requestGpsLocation,
                onRequestNotificationPermission = ::requestNotificationPermission,
            )
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        clearPendingLocationUpdates()
    }

    private fun clearPendingLocationUpdates() {
        val cb = activeLocationCallback ?: return
        activeLocationCallback = null
        try {
            LocationServices.getFusedLocationProviderClient(this).removeLocationUpdates(cb)
        } catch (_: Exception) {
            // Ignore cleanup errors
        }
    }

    private fun requestGpsLocation() {
        val fineGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED

        if (fineGranted || coarseGranted) {
            ensureLocationEnabledThenFetch()
        } else {
            viewModel.setLocating(true)
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                )
            )
        }
    }

    private fun ensureLocationEnabledThenFetch() {
        viewModel.setLocating(true)
        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm != null && LocationManagerCompat.isLocationEnabled(lm)) {
            fetchCurrentDeviceLocation()
            return
        }

        // Trigger Google Play Services 1-tap "Turn on device location -> OK" dialog
        val locReq = LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 3000L).build()
        val settingsReq = LocationSettingsRequest.Builder()
            .addLocationRequest(locReq)
            .setAlwaysShow(true)
            .build()

        LocationServices.getSettingsClient(this)
            .checkLocationSettings(settingsReq)
            .addOnSuccessListener {
                fetchCurrentDeviceLocation()
            }
            .addOnFailureListener { exc ->
                if (exc is ResolvableApiException) {
                    try {
                        val intentSenderReq = IntentSenderRequest.Builder(exc.resolution).build()
                        locationSettingsLauncher.launch(intentSenderReq)
                    } catch (_: Exception) {
                        openLocationSettingsFallback()
                    }
                } else {
                    openLocationSettingsFallback()
                }
            }
    }

    private fun openLocationSettingsFallback() {
        viewModel.onGpsLocationFailed(
            reasonEn = "Location (GPS) is OFF on your phone. Turn on Location in Quick Settings.",
            reasonTa = "உங்கள் மொபைலில் Location (GPS) முடக்கப்பட்டுள்ளது. Quick Settings-ல் இயக்கவும்.",
        )
        try {
            startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
        } catch (_: Exception) {
            // Ignore
        }
    }

    /**
     * Multi-stage indoor + outdoor fix:
     * 1. Fast Wi-Fi/Cell/GPS balanced CurrentLocationRequest (locks indoors in <1s)
     * 2. Active single-update requestLocationUpdates (6s window) for cold-start GPS
     * 3. Fused lastLocation & Android LocationManager (Network/GPS/Passive) fallback
     */
    @SuppressLint("MissingPermission")
    private fun fetchCurrentDeviceLocation() {
        viewModel.setLocating(true)
        clearPendingLocationUpdates()

        val client = LocationServices.getFusedLocationProviderClient(this)
        val cts = CancellationTokenSource()

        val balancedReq = CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY)
            .setMaxUpdateAgeMillis(120_000L)
            .setDurationMillis(5_000L)
            .build()

        client.getCurrentLocation(balancedReq, cts.token)
            .addOnSuccessListener { loc ->
                if (loc != null) {
                    viewModel.onGpsLocationResolved(loc.latitude, loc.longitude)
                } else {
                    requestActiveSingleUpdate(client)
                }
            }
            .addOnFailureListener {
                requestActiveSingleUpdate(client)
            }
    }

    @SuppressLint("MissingPermission")
    private fun requestActiveSingleUpdate(client: FusedLocationProviderClient) {
        var resolved = false
        val activeReq = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 1000L)
            .setMaxUpdates(1)
            .setDurationMillis(6_000L)
            .build()

        val callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                if (resolved) return
                val loc = result.lastLocation
                if (loc != null) {
                    resolved = true
                    clearPendingLocationUpdates()
                    viewModel.onGpsLocationResolved(loc.latitude, loc.longitude)
                }
            }
        }
        activeLocationCallback = callback

        try {
            client.requestLocationUpdates(activeReq, callback, Looper.getMainLooper())
        } catch (_: Exception) {
            fallbackToLastKnownLocation(client)
            return
        }

        // Timeout guard: if active fix doesn't arrive in 6.5s, fall back to cached/platform location
        mainHandler.postDelayed({
            if (!resolved) {
                resolved = true
                clearPendingLocationUpdates()
                fallbackToLastKnownLocation(client)
            }
        }, 6_500L)
    }

    @SuppressLint("MissingPermission")
    private fun fallbackToLastKnownLocation(client: FusedLocationProviderClient) {
        client.lastLocation
            .addOnSuccessListener { last ->
                if (last != null) {
                    viewModel.onGpsLocationResolved(last.latitude, last.longitude)
                } else {
                    val platformLoc = getBestPlatformLastKnownLocation()
                    if (platformLoc != null) {
                        viewModel.onGpsLocationResolved(platformLoc.latitude, platformLoc.longitude)
                    } else {
                        viewModel.onGpsLocationFailed(
                            reasonEn = "Turn on Wi-Fi or Google Location Accuracy to lock your position indoors.",
                            reasonTa = "உள்ளரங்கில் இருப்பிடத்தைக் கண்டறிய Wi-Fi அல்லது Google Location Accuracy ஐ இயக்கவும்.",
                        )
                    }
                }
            }
            .addOnFailureListener {
                val platformLoc = getBestPlatformLastKnownLocation()
                if (platformLoc != null) {
                    viewModel.onGpsLocationResolved(platformLoc.latitude, platformLoc.longitude)
                } else {
                    viewModel.onGpsLocationFailed(
                        reasonEn = "Location lookup failed. Showing your selected Chennai ward.",
                        reasonTa = "இருப்பிடத்தைக் கண்டறிய முடியவில்லை. தேர்ந்தெடுத்த சென்னை பகுதி காட்டப்படுகிறது.",
                    )
                }
            }
    }

    @SuppressLint("MissingPermission")
    private fun getBestPlatformLastKnownLocation(): Location? {
        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = listOf(
            LocationManager.NETWORK_PROVIDER,
            LocationManager.GPS_PROVIDER,
            LocationManager.PASSIVE_PROVIDER,
        )
        var best: Location? = null
        for (p in providers) {
            val loc = try {
                lm.getLastKnownLocation(p)
            } catch (_: Exception) {
                null
            } ?: continue
            if (best == null || loc.time > best.time) {
                best = loc
            }
        }
        return best
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}
