package com.example.capstone;

import android.widget.ImageView;
import android.widget.TextView;

public class LoadingStep {
    private String title;
    private ImageView iconView;
    private TextView textView;

    public LoadingStep(String title, ImageView iconView, TextView textView) {
        this.title = title;
        this.iconView = iconView;
        this.textView = textView;
    }

    public String getTitle() { return title; }
    public ImageView getIconView() { return iconView; }
    public TextView getTextView() { return textView; }
}