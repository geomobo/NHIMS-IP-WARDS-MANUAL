package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

public class creation_room_activity extends AppCompatActivity {

    private session_manager session;
    private FirebaseCon firebaseCon;
    private Button polls_btn, btn_quiz, btn_search, btn_question;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.creation_room_activity);

        // 1. Initialize Bottom Navigation Bar
        Nav_handler.nav(this, "history");

        // Defer hide action to prevent system layout collision
        getWindow().getDecorView().post(() -> {
            ActionBarUtils.hide(creation_room_activity.this);
        });

        // 2. Set multi-colored Title Text via SpannableString
        TextView tv = findViewById(R.id.tv);
        String text = "CHOOSE ACTIVITY YOU WANT TO MAKE";
        android.text.SpannableString spannable = new android.text.SpannableString(text);

        // "CHOOSE ACTIVITY " -> Green (#2D5A3C)
        spannable.setSpan(new android.text.style.ForegroundColorSpan(android.graphics.Color.parseColor("#2D5A3C")),
                0, 16, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);

        // "YOU WANT " -> Blue (#3A89A9)
        spannable.setSpan(new android.text.style.ForegroundColorSpan(android.graphics.Color.parseColor("#3A89A9")),
                16, 25, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);

        // "TO MAKE" -> Red (#D9383A)
        spannable.setSpan(new android.text.style.ForegroundColorSpan(android.graphics.Color.parseColor("#D9383A")),
                25, text.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);

        tv.setText(spannable);

        // Spin up local session manager and network helper
        session = new session_manager(this);
        firebaseCon = new FirebaseCon();

        // Check user role, default to host
        String role = getIntent().getStringExtra("role");
        final String finalRole = (role == null) ? "host" : role;

        // Wire up UI widgets
        polls_btn = findViewById(R.id.btn_polls);
        btn_quiz = findViewById(R.id.btn_quiz);
        btn_search = findViewById(R.id.btn_search);
        btn_question = findViewById(R.id.btn_question);

        // --- Polls Module Button Click ---
        polls_btn.setOnClickListener(v -> createRoom("polls", polls_creation_activity.class, finalRole));

        // --- Quiz Module Button Click ---
        btn_quiz.setOnClickListener(v -> createRoom("quiz", quiz_creation_activity.class, finalRole));

        btn_search.setOnClickListener(v -> createRoom("search", presentation_activity.class, finalRole));

        // --- Open Ended Question Module Button Click ---
        btn_question.setOnClickListener(v -> createRoom("question", openened_question_creation_activity.class, finalRole));
    }

    // Modular Helper to handle room creation across all modules
    private void createRoom(String activityType, Class<?> targetActivity, String role) {
        String hostuserID = session.getUserID();
        if (hostuserID != null) {
            Toast.makeText(creation_room_activity.this, "Requesting " + activityType + " room...", Toast.LENGTH_SHORT).show();
            firebaseCon.roomhost(hostuserID, activityType, new FirebaseCon.room_creation_callback() {
                @Override
                public void onSuccess(String roomCode, String activityType) {
                    Intent intent = new Intent(creation_room_activity.this, targetActivity);
                    intent.putExtra("roomCode", roomCode);
                    intent.putExtra("role", role);
                    startActivity(intent);
                    finish();
                }

                @Override
                public void onFailure(String message) {
                    Toast.makeText(creation_room_activity.this, "DATABASE ERROR (" + activityType + "): " + message, Toast.LENGTH_LONG).show();
                }
            });
        } else {
            Toast.makeText(creation_room_activity.this, "SESSION ERROR: Local User ID is null!", Toast.LENGTH_LONG).show();
        }
    }
}