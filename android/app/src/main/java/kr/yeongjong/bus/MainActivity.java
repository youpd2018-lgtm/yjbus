package kr.yeongjong.bus;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

/** 영종운수 앱 껍데기: 웹 주소를 그대로 열고, 위젯에 쓸 근무 정보를 웹 화면에서 읽어 온다. */
public class MainActivity extends Activity {
    static final String HOME = BuildConfig.HOME_URL;
    static final String HOST = BuildConfig.HOME_HOST;
    private static final int REQ_LOC = 1, REQ_MIC = 2, REQ_FILE = 3, REQ_NOTI = 4;

    static volatile boolean visible = false;
    private WebView web;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean resumed = false;

    private GeolocationPermissions.Callback pendingGeo;
    private String pendingGeoOrigin;
    private PermissionRequest pendingMic;
    private ValueCallback<Uri[]> pendingFile;

    /** 웹 화면의 로그인 이름·근무표를 읽어 위젯용으로 보관하는 스크립트 */
    private static final String SYNC_JS =
        "(function(){try{" +
        "var u=null;try{u=JSON.parse(localStorage.getItem('yeongjong_logged_user')||'null');}catch(e){}" +
        "var who=null;" +
        "if(u&&u.userType==='family'&&u.targetDriver)who=u.targetDriver;" +
        "else who=(u&&u.name)||localStorage.getItem('loggedInUser');" +
        "if(!who||!window.YJAndroid)return;" +
        "var out={who:who,days:{}};" +
        "function ds(o){var d=new Date();d.setDate(d.getDate()+o);" +
        "return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}" +
        "for(var i=-45;i<=45;i++){var k=ds(i);" +
        "var v=localStorage.getItem('jpil_user_'+who+'_sched_'+k);if(!v)continue;" +
        "try{var o=JSON.parse(v);o.edit=!!localStorage.getItem('jpil_user_'+who+'_schededit_'+k);out.days[k]=o;}catch(e){}}" +
        "try{out.sfx=(typeof window.sfxIsOn==='function')?!!window.sfxIsOn():true;}catch(e){out.sfx=true;}" +
        "try{function tx(id){var e=document.getElementById(id);return e?(e.textContent||'').trim():'';}" +
        "var lab=tx('resStopSignSubLabel'),tm=tx('resMainCountdownTimer'),wr=document.getElementById('resMainCountdownTimerWrap');" +
        "var isC=wr&&wr.style.display!=='none'&&tm!=='';var lt=tx('liveCardTimeLeft');" +
        "var cd={label:'',value:''};" +
        "if(isC){cd.label=lab;cd.value=tm;}" +
        "else if(lab.indexOf('운행중')>=0){cd.label='운행중';cd.value=/^\\d{1,2}:\\d{2}(:\\d{2})?$/.test(lt)?lt:'';}" +
        "else{cd.label=lab;}" +
        "out.cd=cd;}catch(e){}" +
        "window.YJAndroid.sync(JSON.stringify(out));" +
        "}catch(e){}})();";

    private final Runnable syncLoop = new Runnable() {
        @Override public void run() {
            if (!resumed) return;
            runSync();
            handler.postDelayed(this, 30000);
        }
    };

    private void runSync() {
        if (web != null) web.evaluateJavascript(SYNC_JS, null);
    }

    public class Bridge {
        @JavascriptInterface public void sync(String json) {
            ShiftStore.saveSnapshot(getApplicationContext(), json);
            handler.post(() -> ShiftWidget.redraw(getApplicationContext()));
            AlarmService.pingRefresh();
        }
        @JavascriptInterface public boolean isApp() { return true; }
        /** 관리자 알림을 받을 주소. 웹이 로그인한 기사 이름으로 서버에 등록한다(js/push_fcm.js) */
        @JavascriptInterface public String pushToken() { return ShiftStore.pushToken(getApplicationContext()); }
        @JavascriptInterface public boolean pushAllowed() {
            return Build.VERSION.SDK_INT < 24 || getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        }
        @JavascriptInterface public void openPushSettings() {
            Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
            handler.post(() -> { try { startActivity(i); } catch (Exception ignored) { } });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0F172A"));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0F172A"));
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        // 안드로이드 15부터 앱이 상태바·내비게이션바 밑까지 그려지므로, 가려지는 만큼(키보드 포함) 안쪽으로 띄운다
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets b = in.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        // 안드로이드 16부터 onBackPressed가 불리지 않으므로 새 방식으로 뒤로 가기를 받는다
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setLoadWithOverviewMode(false);
        s.setUserAgentString(s.getUserAgentString() + " YJBusApp/1");
        web.addJavascriptInterface(new Bridge(), "YJAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { runSync(); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/offline.html");
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin, true, false);
                } else {
                    pendingGeo = cb; pendingGeoOrigin = origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
                }
            }
            @Override public void onPermissionRequest(PermissionRequest req) {
                boolean audio = false;
                for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
                if (!audio) { req.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pendingMic = req;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                }
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = cb;
                try { startActivityForResult(p.createIntent(), REQ_FILE); }
                catch (Exception e) { pendingFile = null; return false; }
                return true;
            }
        });

        Notifier.channels(this);
        try {   // 관리자 알림 주소 받기
            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(t -> ShiftStore.savePushToken(getApplicationContext(), t));
        } catch (Exception ignored) { }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTI);
        else askBatteryOnce();

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(HOME);
    }

    /** 배터리 절약 대상에서 빼 달라고 한 번만 묻는다(화면이 꺼져도 알림음이 울리게) */
    private void askBatteryOnce() {
        try {
            android.content.SharedPreferences sp = getSharedPreferences("yj", MODE_PRIVATE);
            if (sp.getBoolean("bat_asked", false)) return;
            sp.edit().putBoolean("bat_asked", true).apply();
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            if (Build.VERSION.SDK_INT >= 23 && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getPackageName())));
            }
        } catch (Exception ignored) { }
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_NOTI) { askBatteryOnce(); return; }
        boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
        if (code == REQ_LOC && pendingGeo != null) {
            pendingGeo.invoke(pendingGeoOrigin, ok, false); pendingGeo = null;
        } else if (code == REQ_MIC && pendingMic != null) {
            if (ok) pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else pendingMic.deny();
            pendingMic = null;
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && pendingFile != null) {
            pendingFile.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            pendingFile = null;
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        web.onResume();
        handler.postDelayed(syncLoop, 3000);
        visible = true;
        final android.content.Context ac = getApplicationContext();
        new Thread(() -> {
            Sync.runAll(ac);
            if (AlarmService.needed(ac)) {
                try {
                    Intent si = new Intent(ac, AlarmService.class);
                    if (Build.VERSION.SDK_INT >= 26) ac.startForegroundService(si); else ac.startService(si);
                } catch (Exception ignored) { }
            }
        }).start();
    }

    @Override protected void onPause() {
        runSync();
        visible = false;
        resumed = false;
        handler.removeCallbacks(syncLoop);
        web.onPause();
        super.onPause();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** 안드로이드 12 이하의 뒤로 가기 */
    @Override public void onBackPressed() { goBack(); }

    private void goBack() {
        if (web == null) return;
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
