package com.example.capstone;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.widget.Button;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import java.util.HashMap;
import java.util.UUID;

public class main_activity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.main_activity);

        ActionBarUtils.hide(this);
        Nav_handler.nav(this, "home");

        checkActiveSession();

        TextView tv;
        Button btn1, btn2, btn3, btn4, btn5;

        tv = findViewById(R.id.tv);
        String Text = "WELCOME WHAT ARE YOU LOOKING TODO";
        SpannableString ss = new SpannableString(Text);


        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#0E5E4E")), 0, 7, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);


        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#1c9fdc")), 8, 20, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);

        ss.setSpan(new ForegroundColorSpan(Color.parseColor("#d54252")), 21, Text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);


        tv.setText(ss);

        tv = findViewById(R.id.tv);


        btn1 = findViewById(R.id.btn1);
        btn2 = findViewById(R.id.btn2);


        btn1.setOnClickListener(view -> {
            Intent intent = new Intent(this, join_session_activity.class);
            intent.putExtra("role", "participants");
            startActivity(intent);
        });

        btn2.setOnClickListener(view -> {
            Intent intent = new Intent(this, creation_room_activity.class);
            intent.putExtra("role", "host");
            startActivity(intent);
        });
    }

    private void checkActiveSession() {
        session_manager sm = new session_manager(this);
        String savedCode = sm.sessionCode();

        if (savedCode != null && !savedCode.isEmpty()) {
            FirebaseCon firebaseCon = new FirebaseCon();
            firebaseCon.roomDetails(savedCode, new FirebaseCon.room_creation_callback() {
                @Override
                public void onSuccess(String roomCode, String activityType) {
                    // Check if the room is still active
                    firebaseCon.getRootRef().child("rooms").child(roomCode).child("Status")
                            .addListenerForSingleValueEvent(new com.google.firebase.database.ValueEventListener() {
                                @Override
                                public void onDataChange(@androidx.annotation.NonNull com.google.firebase.database.DataSnapshot snapshot) {
                                    String status = snapshot.getValue(String.class);
                                    if ("active".equalsIgnoreCase(status)) {
                                        showRecoveryDialog(roomCode, activityType);
                                    } else {
                                        // Room is no longer active, clear it
                                        sm.createSession(null);
                                    }
                                }

                                @Override
                                public void onCancelled(@androidx.annotation.NonNull com.google.firebase.database.DatabaseError error) {}
                            });
                }

                @Override
                public void onFailure(String message) {
                    // Code invalid or doesn't exist anymore
                    sm.createSession(null);
                }
            });
        }
    }

    private void showRecoveryDialog(String roomCode, String activityType) {
        new androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle("Active Session Found")
                .setMessage("We found an ongoing session (Room: " + roomCode + "). Would you like to rejoin?")
                .setPositiveButton("Rejoin", (dialog, which) -> {
                    Intent intent;
                    if ("presentation".equals(activityType)) {
                        intent = new Intent(this, ParticipantPresentationActivity.class);
                        intent.putExtra("ROOM_CODE", roomCode);
                    } else if ("polls".equals(activityType)) {
                        intent = new Intent(this, polls_creation_activity.class);
                        intent.putExtra("roomCode", roomCode);
                    } else if ("quiz".equals(activityType)) {
                        intent = new Intent(this, quiz_creation_activity.class);
                        intent.putExtra("roomCode", roomCode);
                    } else {
                        intent = new Intent(this, openened_question_creation_activity.class);
                        intent.putExtra("roomCode", roomCode);
                    }
                    intent.putExtra("role", "participants");
                    startActivity(intent);
                })
                .setNegativeButton("Ignore", (dialog, which) -> {
                    session_manager sm = new session_manager(this);
                    sm.createSession(null); // Clear session if they ignore it
                })
                .show();
    }

}
