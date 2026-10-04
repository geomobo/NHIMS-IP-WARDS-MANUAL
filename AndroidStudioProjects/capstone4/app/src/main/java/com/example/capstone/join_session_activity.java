package com.example.capstone;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

public class join_session_activity extends AppCompatActivity {

    private session_manager session;

    @Override
    protected void onCreate(Bundle savedInstanceState){
        super.onCreate(savedInstanceState);
        setContentView(R.layout.join_session_activity);

        // Deferring the hide action slightly until the layout window is fully alive
        // to prevent display handler race condition crashes.
        getWindow().getDecorView().post(() -> {
            ActionBarUtils.hide(join_session_activity.this);
        });

        Nav_handler.nav(this, "history");
        TextView textview;
        EditText et_code;
        Button joinbtn;
        FirebaseCon firebaseCon;

        firebaseCon = new FirebaseCon();
        session = new session_manager(this);

        // Splitting and coloring the title text to fit our dashboard's UI aesthetic
        textview = findViewById(R.id.tv1);
        String text = "YOU WANT TO JOIN \n THE SESSION";
        SpannableString ss = new SpannableString(text);

        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#376445")), 0, 3, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#31a4c9")), 4, 17, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#c15654")), 19, 30, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        textview.setText(ss);

        joinbtn = findViewById(R.id.joinbtn);
        et_code = findViewById(R.id.et_code);

        joinbtn.setOnClickListener(v -> {
            String token = et_code.getText().toString().trim().toUpperCase();

            // Simple validation guard so we don't ping Firebase with completely blank spaces
            if (token.isEmpty()) {
                Toast.makeText(this, "Please enter a room code", Toast.LENGTH_SHORT).show();
                return;
            }

            // Pinging the database to verify if this code exists and what module is attached to it
            firebaseCon.roomJoin(token, new FirebaseCon.room_creation_callback() {
                final String role = "participants";

                @Override
                public void onSuccess(String roomCode, String activityType) { // MATCHED CALLBACK CONTRACT
                    // Save the token locally in SharedPrefs so we can recover session context if needed
                    session.createSession(token);

                    Intent intent = null;

                    // Evaluating the module type saved in Firebase to drop the user on the correct screen
                    switch (activityType) {
                        case "polls":
                            intent = new Intent(join_session_activity.this, polls_creation_activity.class);
                            break;
                        case "quiz":
                            intent = new Intent(join_session_activity.this, quiz_creation_activity.class);
                            break;
                        case "question":
                            intent = new Intent(join_session_activity.this, openened_question_creation_activity.class);
                            break;
                        case "presentation":
                            intent = new Intent(join_session_activity.this, ParticipantPresentationActivity.class);
                            intent.putExtra("ROOM_CODE", token);
                            break;
                        default:
                            Toast.makeText(join_session_activity.this, "Unknown room configuration type", Toast.LENGTH_SHORT).show();
                            return;
                    }

                    if (intent != null) {
                        intent.putExtra("roomCode", token);
                        intent.putExtra("role", role);
                        startActivity(intent);
                        finish(); // Clearing this loader activity from the back stack trace
                    }
                } 

                @Override
                public void onFailure(String message) {
                    Toast.makeText(join_session_activity.this, "Failed to join: " + message, Toast.LENGTH_LONG).show();
                }
            });
        });
    }
}