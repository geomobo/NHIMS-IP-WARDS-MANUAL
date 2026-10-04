package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

public class room_confirmation extends AppCompatActivity {

    private static final String TAG = "ROOM_CONFIRM_DEBUG";

    private TextView roomType;
    private TextView roomCode;
    private Button sharedBTN;
    private Button enterBTN;

    private String code;
    private String fetchedActivityType;

    public FirebaseCon firebaseCon;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.room_created_activity);

        firebaseCon = new FirebaseCon();

        getWindow().getDecorView().post(() -> {
            ActionBarUtils.hide(room_confirmation.this);
        });

        // 1. Get Room Code (Standardize on roomCode)
        code = getIntent().getStringExtra("roomCode");
        if (code == null || code.isEmpty()) {
            code = getIntent().getStringExtra("ROOM_CODE");
        }

        if (code == null || code.isEmpty()) {
            Toast.makeText(this, "Room Code missing", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        roomType = findViewById(R.id.roomtype);
        roomCode = findViewById(R.id.roomCode);
        sharedBTN = findViewById(R.id.sharedBTN);
        enterBTN = findViewById(R.id.enterBTN);

        Fetch_Room_Details();

        if (sharedBTN != null) {
            sharedBTN.setOnClickListener(v -> shareCode(code));
        }

        if (enterBTN != null) {
            enterBTN.setOnClickListener(v -> responceRoom());
        }

        Nav_handler.nav(this, "history");
    }

    public void Fetch_Room_Details() {
        firebaseCon.roomDetails(code, new FirebaseCon.room_creation_callback() {
            @Override
            public void onSuccess(String rCode, String activityType) {
                fetchedActivityType = activityType;

                if (roomCode != null) {
                    roomCode.setText(rCode.toUpperCase());
                }

                if (activityType != null && roomType != null && !activityType.isEmpty()) {
                    String type = activityType.substring(0, 1).toUpperCase() + activityType.substring(1);
                    roomType.setText(type + " Created!");
                }
            }

            @Override
            public void onFailure(String message) {
                Toast.makeText(room_confirmation.this, "Failed to load room details", Toast.LENGTH_SHORT).show();
            }
        });
    }

    public void shareCode(String roomCode) {
        if (roomCode == null || roomCode.isEmpty()) return;
        String url = "https://BibleConnect.app/join?roomCode=" + roomCode.toUpperCase();
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType("text/plain");
        shareIntent.putExtra(Intent.EXTRA_TEXT, url);
        startActivity(Intent.createChooser(shareIntent, "Share via"));
    }

    public void responceRoom() {
        String type = getIntent().getStringExtra("activityType");
        if (type == null || type.isEmpty()) {
            type = fetchedActivityType;
        }

        if (type == null || type.isEmpty()) {
            Toast.makeText(this, "Waiting for room details...", Toast.LENGTH_SHORT).show();
            return;
        }

        Intent intent = new Intent(this, response_activity.class);
        intent.putExtra("roomCode", code);
        intent.putExtra("activityType", type);
        intent.putExtra("isHost", true);

        startActivity(intent);
        finish();
    }
}