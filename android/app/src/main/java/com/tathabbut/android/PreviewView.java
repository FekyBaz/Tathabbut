package com.tathabbut.android;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;

import com.tathabbut.android.core.Classifier;
import com.tathabbut.android.core.TreeAnalyzer;

import java.util.ArrayList;
import java.util.List;

/**
 * Draws a fake feed and runs the real analyzer over it, so the cover geometry can be seen without
 * opening Facebook. Nothing here is a screenshot of Facebook: it is the app's own sample.
 */
public final class PreviewView extends View {

    private static final String[][] COMMENTS = {
            {"Mohamed Soliman", "ربنا يكرمك يا هندسة، شغل نضيف"},
            {"Ahmed Ali", "انت غبي جدا ومش فاهم حاجة"},
            {"Sara Hassan", "تسلم ايدك، استمر"},
            {"Omar Mostafa", "هههههههههههههههههههههههه"},
            {"Nour Adel", "معلش المرة الجاية هتكون أحسن"},
    };

    private final TextPaint authorPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint bodyPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint captionPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Paint coverFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint coverBorder = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint cardFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final Classifier classifier = new Classifier();

    public PreviewView(Context context) {
        super(context);
        authorPaint.setColor(Color.parseColor("#111827"));
        authorPaint.setTextSize(34f);
        authorPaint.setFakeBoldText(true);
        bodyPaint.setColor(Color.parseColor("#1F2937"));
        bodyPaint.setTextSize(40f);
        captionPaint.setColor(Color.parseColor("#4B5563"));
        captionPaint.setTextSize(30f);
        coverFill.setColor(Color.argb(235, 24, 26, 32));
        coverBorder.setColor(Color.argb(90, 255, 255, 255));
        coverBorder.setStyle(Paint.Style.STROKE);
        coverBorder.setStrokeWidth(2f);
        cardFill.setColor(Color.parseColor("#FFFFFF"));
        setBackgroundColor(Color.parseColor("#E5E7EB"));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        List<TreeAnalyzer.Node> nodes = new ArrayList<>();
        int y = 40;
        int width = getWidth() - 48;
        for (String[] comment : COMMENTS) {
            int textHeight = layout(comment[1], width - 48).getHeight();
            int cardHeight = 40 + textHeight + 40;
            rect.set(24, y, getWidth() - 24, y + cardHeight);
            canvas.drawRoundRect(rect, 24f, 24f, cardFill);
            canvas.drawText(comment[0], 48, y + 52, authorPaint);
            canvas.save();
            canvas.translate(48, y + 76);
            layout(comment[1], width - 48).draw(canvas);
            canvas.restore();
            nodes.add(new TreeAnalyzer.Node(comment[1], null, "android.view.View",
                    24, y, getWidth() - 24, y + cardHeight, 3, true));
            y += cardHeight + 24;
        }
        TreeAnalyzer.Result result = TreeAnalyzer.analyze(nodes, classifier, getWidth(), getHeight());
        for (TreeAnalyzer.Cover cover : result.covers) {
            rect.set(cover.left, cover.top, cover.right, cover.bottom);
            canvas.drawRoundRect(rect, 24f, 24f, coverFill);
            canvas.drawRoundRect(rect, 24f, 24f, coverBorder);
            canvas.drawText("محتوى محجوب · " + cover.ruleId, cover.left + 24f, cover.top + 44f, captionPaint);
        }
        canvas.drawText(COMMENTS.length + " comments · " + result.covers.size() + " covered",
                24f, getHeight() - 24f, captionPaint);
    }

    private Layout layout(String text, int width) {
        return StaticLayout.Builder.obtain(text, 0, text.length(), bodyPaint, Math.max(1, width))
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .build();
    }
}
