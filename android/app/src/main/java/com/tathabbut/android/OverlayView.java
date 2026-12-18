package com.tathabbut.android;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.text.TextPaint;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * One hidden comment: the node's own rectangle painted in the feed's background colour, with the
 * extension's notice text and reveal pill drawn inside it.
 *
 * <p>A black slab is louder than the comment it replaces. The extension hides a comment and leaves a
 * thin line of small grey text and a small rounded button, so this paints the same thing. With the Ajr
 * option on, the notice becomes the extension's green-tinted reminder instead. The window itself is not
 * touchable: the pill is, and a tap on the pill is what reveals. Keeping the rest of the rectangle
 * pass-through means a drag that starts on a hidden comment still scrolls the feed.
 */
public final class OverlayView extends View {

    public interface OnReveal {
        void reveal(String key);
    }

    private static final float NOTICE_SP = 12f;
    private static final float NOTICE_LINE_HEIGHT = 1.35f;
    private static final float PILL_SP = 11f;
    private static final float MIN_PILL_HEIGHT_DP = 14f;
    private static final float AJR_SP = 13f;
    private static final float AJR_LINE_HEIGHT = 1.5f;
    private static final float AJR_SOURCE_SP = 11f;
    private static final float AJR_PAD_H_DP = 10f;
    private static final float AJR_PAD_V_DP = 6f;
    private static final float AJR_BORDER_DP = 3f;
    private static final float AJR_RADIUS_DP = 8f;

    private final CoverStyle style;
    private final Paint backgroundPaint = new Paint();
    private final TextPaint noticePaint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
    private final TextPaint ajrPaint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
    private final TextPaint ajrSourcePaint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
    private final Paint ajrFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ajrBorder = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pillFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pillStroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint pillLabel = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
    private final RectF pill = new RectF();
    private final RectF ajrBox = new RectF();

    private String ajrText;
    private String ajrSource;

    public OverlayView(Context context, CoverStyle style, String ajrText, String ajrSource) {
        super(context);
        this.style = style;
        this.ajrText = ajrText;
        this.ajrSource = ajrSource;
        backgroundPaint.setColor(style.background);

        noticePaint.setColor(style.text);
        noticePaint.setTextSize(NOTICE_SP * style.scaledDensity);
        noticePaint.setAlpha(Math.round(0.75f * 255f));
        noticePaint.setTextAlign(style.rtl ? TextPaint.Align.RIGHT : TextPaint.Align.LEFT);

        ajrPaint.setColor(style.ajrText);
        ajrPaint.setTextSize(AJR_SP * style.scaledDensity);
        ajrPaint.setAlpha(Math.round(0.95f * 255f));
        ajrPaint.setTextAlign(style.rtl ? TextPaint.Align.RIGHT : TextPaint.Align.LEFT);

        ajrSourcePaint.setColor(style.ajrSource);
        ajrSourcePaint.setTextSize(AJR_SOURCE_SP * style.scaledDensity);
        ajrSourcePaint.setAlpha(Math.round(0.7f * 255f));
        ajrSourcePaint.setTextAlign(style.rtl ? TextPaint.Align.RIGHT : TextPaint.Align.LEFT);

        ajrFill.setColor(style.ajrBackground);
        ajrBorder.setColor(style.ajrBorder);

        pillFill.setColor(style.pillBackground);
        pillStroke.setColor(style.pillBorder);
        pillStroke.setStyle(Paint.Style.STROKE);
        pillStroke.setStrokeWidth(1f * style.density);

        pillLabel.setColor(style.pillText);
        pillLabel.setTextSize(PILL_SP * style.scaledDensity);
        pillLabel.setFakeBoldText(true);
        pillLabel.setTextAlign(TextPaint.Align.CENTER);

        setWillNotDraw(false);
    }

    public boolean isAjr() {
        return ajrText != null && !ajrText.isEmpty();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int width = getWidth();
        int height = getHeight();
        if (width <= 0 || height <= 0) {
            return;
        }
        canvas.drawRect(0, 0, width, height, backgroundPaint);
        float contentBottom = isAjr() ? drawAjr(canvas, width, height) : drawNotice(canvas, width, height);
        layoutPill(width, height, contentBottom);
        float radius = pill.height() / 2f;
        canvas.drawRoundRect(pill, radius, radius, pillFill);
        canvas.drawRoundRect(pill, radius, radius, pillStroke);
        float baseline = pill.centerY() - (pillLabel.ascent() + pillLabel.descent()) / 2f;
        canvas.drawText(style.revealLabel, pill.centerX(), baseline, pillLabel);
    }

    /** The pill in this view's coordinates, so the touch window can sit exactly on it. */
    public Rect pillRect(int width, int height) {
        float contentBottom;
        if (isAjr()) {
            contentBottom = ajrContentBottom(width, height);
        } else {
            float padV = 2f * style.density;
            List<String> lines = noticeLines(width - 8f * style.density, height, padV);
            contentBottom = padV + lines.size() * noticeLineHeight() + (lines.isEmpty() ? 0f : 4f * style.density);
        }
        layoutPill(width, height, contentBottom);
        return new Rect(Math.round(pill.left), Math.round(pill.top),
                Math.round(pill.right), Math.round(pill.bottom));
    }

    /** Whether this size has room for the notice at all, or only the pill fits. */
    public boolean showsNotice(int width, int height) {
        if (isAjr()) {
            return !ajrLines(width, height).isEmpty();
        }
        return !noticeLines(width - 8f * style.density, height, 2f * style.density).isEmpty();
    }

    private float noticeLineHeight() {
        return NOTICE_SP * style.scaledDensity * NOTICE_LINE_HEIGHT;
    }

    private float pillHeight() {
        float border = 1f * style.density;
        float pillPadV = 2f * style.density;
        return (pillLabel.descent() - pillLabel.ascent()) + 2f * (pillPadV + border);
    }

    private float drawNotice(Canvas canvas, int width, int height) {
        float padH = 4f * style.density;
        float padV = 2f * style.density;
        float lineHeight = noticeLineHeight();
        List<String> lines = noticeLines(width - 2f * padH, height, padV);
        for (int i = 0; i < lines.size(); i++) {
            float baseline = padV + i * lineHeight - noticePaint.ascent();
            float x = style.rtl ? width - padH : padH;
            canvas.drawText(lines.get(i), x, baseline, noticePaint);
        }
        return padV + lines.size() * lineHeight + (lines.isEmpty() ? 0f : 4f * style.density);
    }

    /**
     * The Ajr notice: a green-tinted box with the reminder in quotes and the source label beside it or
     * under it, as the extension's flex row with wrap does.
     */
    private float drawAjr(Canvas canvas, int width, int height) {
        float padV = 2f * style.density;
        List<String> lines = ajrLines(width, height);
        if (lines.isEmpty()) {
            return padV;
        }
        float boxHeight = ajrBoxHeight(lines);
        float left = 0f;
        float right = width;
        float top = padV;
        ajrBox.set(left, top, right, top + boxHeight);
        float radius = AJR_RADIUS_DP * style.density;
        canvas.drawRoundRect(ajrBox, radius, radius, ajrFill);
        float borderWidth = AJR_BORDER_DP * style.density;
        RectF edge = new RectF(style.rtl ? right - borderWidth : left, top,
                style.rtl ? right : left + borderWidth, top + boxHeight);
        canvas.drawRoundRect(edge, radius, radius, ajrBorder);

        float padH = AJR_PAD_H_DP * style.density;
        float textStart = style.rtl ? right - borderWidth - padH : left + borderWidth + padH;
        float lineHeight = AJR_SP * style.scaledDensity * AJR_LINE_HEIGHT;
        float firstBaseline = top + AJR_PAD_V_DP * style.density - ajrPaint.ascent();
        for (int i = 0; i < lines.size(); i++) {
            canvas.drawText(lines.get(i), textStart, firstBaseline + i * lineHeight, ajrPaint);
        }
        if (ajrSource != null && !ajrSource.isEmpty()) {
            float sourceLineHeight = AJR_SOURCE_SP * style.scaledDensity * AJR_LINE_HEIGHT;
            float sourceBaseline = firstBaseline + lines.size() * lineHeight
                    - ajrSourcePaint.ascent() + (sourceLineHeight - lineHeight) / 2f;
            float sourceX = style.rtl ? right - borderWidth - padH : left + borderWidth + padH;
            if (sourceBaseline - ajrSourcePaint.ascent() < ajrBox.bottom - AJR_PAD_V_DP * style.density) {
                canvas.drawText(ajrSource, sourceX, sourceBaseline, ajrSourcePaint);
            }
        }
        return ajrBox.bottom + 4f * style.density;
    }

    private float ajrBoxHeight(List<String> lines) {
        float padV = AJR_PAD_V_DP * style.density * 2f;
        float lineHeight = AJR_SP * style.scaledDensity * AJR_LINE_HEIGHT;
        return padV + lines.size() * lineHeight;
    }

    private float ajrContentBottom(int width, int height) {
        List<String> lines = ajrLines(width, height);
        if (lines.isEmpty()) {
            return 2f * style.density;
        }
        return 2f * style.density + ajrBoxHeight(lines) + 4f * style.density;
    }

    /** The reminder wrapped into as many lines as fit above the pill, ellipsised when it has to be. */
    private List<String> ajrLines(int width, int height) {
        List<String> out = new ArrayList<>();
        if (!isAjr()) {
            return out;
        }
        float padH = AJR_PAD_H_DP * style.density;
        float borderWidth = AJR_BORDER_DP * style.density;
        float textWidth = width - 2f * padH - borderWidth;
        if (textWidth <= 0f) {
            return out;
        }
        float lineHeight = AJR_SP * style.scaledDensity * AJR_LINE_HEIGHT;
        float budget = height - 4f * style.density - pillHeight() - 4f * style.density
                - 2f * AJR_PAD_V_DP * style.density;
        int maxLines = (int) Math.floor(budget / lineHeight);
        if (maxLines <= 0) {
            return out;
        }
        List<String> wrapped = wrap(ajrPaint, ajrText, textWidth);
        if (wrapped.size() <= maxLines) {
            return wrapped;
        }
        List<String> trimmed = new ArrayList<>(wrapped.subList(0, maxLines));
        String last = trimmed.get(maxLines - 1);
        while (last.length() > 1 && ajrPaint.measureText(last + "…") > textWidth) {
            last = last.substring(0, last.length() - 1);
        }
        trimmed.set(maxLines - 1, last + "…");
        return trimmed;
    }

    private void layoutPill(int width, int height, float wantedTop) {
        float padH = 4f * style.density;
        float padV = 2f * style.density;
        float border = 1f * style.density;
        float pillPadH = 9f * style.density;
        float pillPadV = 2f * style.density;

        float labelWidth = pillLabel.measureText(style.revealLabel);
        float pillWidth = labelWidth + 2f * (pillPadH + border);
        float height2 = (pillLabel.descent() - pillLabel.ascent()) + 2f * (pillPadV + border);
        float maxWidth = Math.max(0f, width - 2f * padH);
        if (pillWidth > maxWidth) {
            pillWidth = maxWidth;
        }
        float maxHeight = Math.max(MIN_PILL_HEIGHT_DP * style.density, height - 2f * padV);
        if (height2 > maxHeight) {
            height2 = maxHeight;
        }
        float top = wantedTop;
        if (top + height2 > height - padV) {
            top = Math.max(padV, height - padV - height2);
        }
        float left = style.rtl ? width - padH - pillWidth : padH;
        if (left < padH) {
            left = padH;
        }
        pill.set(left, top, left + pillWidth, top + height2);
    }

    /** The notice wrapped into as many lines as fit above the pill, ellipsised when it has to be. */
    private List<String> noticeLines(float width, int height, float padV) {
        List<String> out = new ArrayList<>();
        if (width <= 0f) {
            return out;
        }
        float lineHeight = noticeLineHeight();
        float budget = height - 2f * padV - pillHeight() - 4f * style.density;
        int maxLines = (int) Math.floor(budget / lineHeight);
        if (maxLines <= 0) {
            return out;
        }
        List<String> wrapped = wrap(noticePaint, style.notice, width);
        if (wrapped.size() <= maxLines) {
            return wrapped;
        }
        List<String> trimmed = new ArrayList<>(wrapped.subList(0, maxLines));
        String last = trimmed.get(maxLines - 1);
        while (last.length() > 1 && noticePaint.measureText(last + "…") > width) {
            last = last.substring(0, last.length() - 1);
        }
        trimmed.set(maxLines - 1, last + "…");
        return trimmed;
    }

    private List<String> wrap(TextPaint paint, String text, float width) {
        List<String> lines = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String word : text.split(" ")) {
            String candidate = current.length() == 0 ? word : current + " " + word;
            if (paint.measureText(candidate) <= width || current.length() == 0) {
                current.setLength(0);
                current.append(candidate);
            } else {
                lines.add(current.toString());
                current.setLength(0);
                current.append(word);
            }
        }
        if (current.length() > 0) {
            lines.add(current.toString());
        }
        return lines;
    }
}
