package com.tathabbut.android;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import com.tathabbut.android.core.RulesData;

import java.io.File;
import java.util.Locale;

/** One screen: the switch, three knobs, the dump, the replay, and a sample feed. */
public final class MainActivity extends Activity implements DumpRequest.Listener {

    private TextView serviceStatus;
    private TextView dumpStatus;
    private Button shareButton;
    private Button replayButton;
    private CheckBox masterSwitch;
    private File lastDump;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(buildUi());
        handleDebugIntent(getIntent());
        lastDump = latestDump();
        if (lastDump != null) {
            showDumpReady(lastDump);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        DumpRequest.setListener(this);
        refreshStatus();
    }

    @Override
    protected void onPause() {
        DumpRequest.setListener(null);
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleDebugIntent(intent);
    }

    /**
     * CI drives the app through the launch intent instead of tapping pixels. Only honoured when the
     * APK is debuggable, so a release build ignores it entirely.
     */
    private void handleDebugIntent(Intent intent) {
        if (intent == null) {
            return;
        }
        // Logged before the debuggable check: a debug intent that never arrives must be visible in the
        // log, otherwise a silent no-op looks exactly like a feature that does not work.
        android.util.Log.i("TATHABBUT_SERVICE", "intent seen extras=" + intent.getExtras());
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            return;
        }
        android.util.Log.i("TATHABBUT_SERVICE", "debug intent enable="
                + intent.getBooleanExtra("enable", false) + " auto_dump="
                + intent.getBooleanExtra("auto_dump", false));
        if (intent.getBooleanExtra("enable", false)) {
            AppSettings.setEnabled(this, true);
            if (masterSwitch != null) {
                masterSwitch.setChecked(true);
            }
        }
        if (intent.hasExtra("ajr")) {
            AppSettings.setReplaceWithAjr(this, intent.getBooleanExtra("ajr", false));
            android.util.Log.i("TATHABBUT_SERVICE", "ajr " + intent.getBooleanExtra("ajr", false));
        }
        String language = intent.getStringExtra("language");
        if (language != null && (language.equals("ar") || language.equals("en") || language.equals("auto"))) {
            AppSettings.setLanguage(this, language);
            android.util.Log.i("TATHABBUT_SERVICE", "language set to " + language);
        }
        if (intent.getBooleanExtra("auto_dump", false)) {
            DumpRequest.arm();
            dumpStatus.setText("مستني فيسبوك… (تشغيل آلي)");
        }
    }

    private View buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setPadding(48, 64, 48, 48);

        TextView title = new TextView(this);
        title.setText("تثبّت — فلتر كومنتات فيسبوك");
        title.setTextSize(26f);
        title.setTextColor(Color.parseColor("#111827"));
        root.addView(title);

        TextView intro = new TextView(this);
        intro.setText("التطبيق بيقرا الكومنتات اللي فيسبوك بيعرضها على شاشتك، وبيغطي اللي يطابق قواعد الإساءة. "
                + "بيشتغل بس وفيسبوك (أو فيسبوك لايت) قدامك، ومفيهوش إذن إنترنت.");
        intro.setTextSize(15f);
        intro.setPadding(0, 16, 0, 24);
        root.addView(intro);

        masterSwitch = new CheckBox(this);
        masterSwitch.setText("الفلاتر شغالة");
        masterSwitch.setChecked(AppSettings.isEnabled(this));
        masterSwitch.setOnCheckedChangeListener((v, checked) -> {
            AppSettings.setEnabled(this, checked);
            refreshStatus();
        });
        root.addView(masterSwitch);

        Button enable = new Button(this);
        enable.setText("١. افتح إعدادات إمكانية الوصول وشغّل تثبّت");
        enable.setOnClickListener(v -> {
            try {
                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
            } catch (RuntimeException e) {
                Toast.makeText(this, "افتح الإعدادات > إمكانية الوصول > تثبّت", Toast.LENGTH_LONG).show();
            }
        });
        root.addView(enable, matchWidth());

        serviceStatus = new TextView(this);
        serviceStatus.setTextSize(15f);
        serviceStatus.setPadding(0, 12, 0, 28);
        root.addView(serviceStatus);

        Button dump = new Button(this);
        dump.setText("٢. سجّل لقطة من شاشة فيسبوك");
        dump.setOnClickListener(v -> {
            DumpRequest.arm();
            dumpStatus.setText("مستني فيسبوك… افتح بوست فيه كومنتات، واللقطة بتتسجل لوحدها أول ما الشاشة تتغير.");
            Toast.makeText(this, "افتح فيسبوك دلوقتي", Toast.LENGTH_SHORT).show();
        });
        root.addView(dump, matchWidth());

        dumpStatus = new TextView(this);
        dumpStatus.setTextSize(14f);
        dumpStatus.setPadding(0, 12, 0, 12);
        dumpStatus.setText("مفيش لقطة لسه.");
        root.addView(dumpStatus);

        shareButton = new Button(this);
        shareButton.setText("٣. ابعت اللقطة");
        shareButton.setEnabled(false);
        shareButton.setOnClickListener(v -> shareDump());
        root.addView(shareButton, matchWidth());

        replayButton = new Button(this);
        replayButton.setText("جرّب الغطا على نفس الشاشة (من اللقطة)");
        replayButton.setEnabled(false);
        replayButton.setOnClickListener(v -> {
            if (lastDump == null) {
                return;
            }
            DumpRequest.armReplay(lastDump);
            Toast.makeText(this, "ارجع لفيسبوك على نفس الشاشة اللي سجلتها", Toast.LENGTH_LONG).show();
        });
        root.addView(replayButton, matchWidth());

        root.addView(sectionLabel("الحساسية"));
        TextView thresholdValue = new TextView(this);
        thresholdValue.setTextSize(14f);
        SeekBar threshold = new SeekBar(this);
        float current = (float) AppSettings.classifierSettings(this).threshold;
        threshold.setMax(35);
        threshold.setProgress(Math.round((current - 0.60f) / 0.01f));
        thresholdValue.setText(describeThreshold(current));
        threshold.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                float value = 0.60f + progress * 0.01f;
                thresholdValue.setText(describeThreshold(value));
                AppSettings.setThreshold(MainActivity.this, value);
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {
            }

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {
            }
        });
        root.addView(thresholdValue);
        root.addView(threshold, matchWidth());

        CheckBox noise = new CheckBox(this);
        noise.setText("غطّي الكومنتات اللي كلها ضحك أو إيموجي");
        noise.setChecked(AppSettings.classifierSettings(this).hideNoise);
        noise.setOnCheckedChangeListener((v, checked) -> AppSettings.setHideNoise(this, checked));
        root.addView(noise);

        CheckBox ajr = new CheckBox(this);
        ajr.setText("بدّل الغطا بذكر من «أجر لا ينقطع»");
        ajr.setChecked(AppSettings.replaceWithAjr(this));
        ajr.setOnCheckedChangeListener((v, checked) -> AppSettings.setReplaceWithAjr(this, checked));
        root.addView(ajr);

        Button preview = new Button(this);
        preview.setText("معاينة على فيد تجريبي");
        preview.setOnClickListener(v -> startActivity(new Intent(this, PreviewActivity.class)));
        root.addView(preview, matchWidth());

        TextView footer = new TextView(this);
        footer.setTextSize(13f);
        footer.setTextColor(Color.parseColor("#4B5563"));
        footer.setPadding(0, 32, 0, 0);
        footer.setText("القواعد " + RulesData.PATTERN_SOURCE[0].length + " للتحرش، "
                + RulesData.PATTERN_SOURCE[1].length + " للكراهية، "
                + RulesData.PATTERN_SOURCE[2].length + " للتهديد، "
                + RulesData.PATTERN_SOURCE[3].length + " للسبام — مولّدة آليًا من قواعد الإضافة.");
        root.addView(footer);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        return scroll;
    }

    private static String describeThreshold(float value) {
        // Lower threshold = weaker evidence still hides = more sensitive.
        String band = value <= 0.70f ? "حساس (بيحجب أكتر)" : value >= 0.90f ? "صارم (بيحجب أقل)" : "متوازن";
        return String.format(Locale.US, "%s · العتبة %.2f", band, value);
    }

    private TextView sectionLabel(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(16f);
        view.setPadding(0, 32, 0, 8);
        return view;
    }

    private static LinearLayout.LayoutParams matchWidth() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private void refreshStatus() {
        boolean serviceOn = isServiceEnabled();
        boolean filterOn = AppSettings.isEnabled(this);
        String text;
        if (!serviceOn) {
            text = "الحالة: الخدمة مقفولة من إعدادات أندرويد. مفيش حاجة بتتقرا.";
        } else if (!filterOn) {
            text = "الحالة: الخدمة شغالة بس الفلاتر مقفولة من هنا. مفيش حاجة بتتقرا.";
        } else {
            text = "الحالة: شغال. بيقرا فيسبوك بس، وبس لما يكون قدامك.";
        }
        serviceStatus.setText(text);
        serviceStatus.setTextColor(serviceOn && filterOn
                ? Color.parseColor("#166534") : Color.parseColor("#991B1B"));
    }

    private boolean isServiceEnabled() {
        String enabled = Settings.Secure.getString(getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (enabled == null) {
            return false;
        }
        String target = getPackageName() + "/" + TathabbutService.class.getName();
        for (String part : enabled.split(":")) {
            if (part.equalsIgnoreCase(target)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void onDumpReady(File file, int nodeCount, int textNodes, int covers) {
        lastDump = file;
        showDumpReady(file);
        dumpStatus.setText(String.format(Locale.US,
                "اللقطة اتسجلت: %d عنصر، منهم %d فيهم نص، و%d اتغطوا.%nاضغط «ابعت اللقطة» وابعت الملف (%s) على تليجرام أو واتساب.",
                nodeCount, textNodes, covers, file.getName()));
    }

    private void showDumpReady(File file) {
        lastDump = file;
        if (shareButton != null) {
            shareButton.setEnabled(true);
        }
        if (replayButton != null) {
            replayButton.setEnabled(true);
        }
    }

    private File latestDump() {
        File dir = new File(getFilesDir(), "dumps");
        if (!dir.isDirectory()) {
            return null;
        }
        File[] files = dir.listFiles();
        if (files == null || files.length == 0) {
            return null;
        }
        File newest = files[0];
        for (File file : files) {
            if (file.lastModified() > newest.lastModified()) {
                newest = file;
            }
        }
        return newest;
    }

    private void shareDump() {
        if (lastDump == null || !lastDump.exists()) {
            Toast.makeText(this, "مفيش لقطة مسجلة.", Toast.LENGTH_SHORT).show();
            return;
        }
        Uri uri = DumpProvider.uriFor(this, lastDump);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("application/json");
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.putExtra(Intent.EXTRA_SUBJECT, "Tathabbut dump " + lastDump.getName());
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(send, "ابعت اللقطة"));
    }
}
