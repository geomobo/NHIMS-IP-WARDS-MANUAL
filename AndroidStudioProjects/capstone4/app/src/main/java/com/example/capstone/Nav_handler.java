package com.example.capstone;

import android.app.Activity;
import android.content.Intent;
import android.widget.LinearLayout;

public class Nav_handler {

    public static void nav(Activity activity, String tab) {
        LinearLayout navHome = activity.findViewById(R.id.navHome);
        LinearLayout navSession = activity.findViewById(R.id.navSession);
        LinearLayout navSettings = activity.findViewById(R.id.navSettings);
        LinearLayout navLogout = activity.findViewById(R.id.navLogout);

        if (navHome == null || navSession == null) return;

        // Visual feedback based on active tab
        navHome.setAlpha("home".equals(tab) ? 1.0f : 0.5f);
        navSession.setAlpha("history".equals(tab) ? 1.0f : 0.5f);
        if (navSettings != null) navSettings.setAlpha("settings".equals(tab) ? 1.0f : 0.5f);
        if (navLogout != null) navLogout.setAlpha(0.5f);

        // Click listeners for bottom navigation
        navHome.setOnClickListener(v -> navigateTo(activity, main_activity.class, tab, "home"));
        navSession.setOnClickListener(v -> navigateTo(activity, history_activity.class, tab, "history"));

        if (navSettings != null) {
            navSettings.setOnClickListener(v -> navigateTo(activity, settings_activity.class, tab, "settings"));
        }

        if (navLogout != null) {
            navLogout.setOnClickListener(v -> {
                session_manager sm = new session_manager(activity);
                sm.logout();

                Intent intent = new Intent(activity, signin_activity.class);
                intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                activity.startActivity(intent);
                activity.finish();
            });
        }
    }

    private static void navigateTo(Activity activity, Class<?> targetActivity, String currentTab, String targetTabName) {
        if (!currentTab.equalsIgnoreCase(targetTabName)) {
            Intent intent = new Intent(activity, targetActivity);
            activity.startActivity(intent);
            activity.overridePendingTransition(0, 0); // Smooth non-flicker transition
            activity.finish();
        }
    }
}