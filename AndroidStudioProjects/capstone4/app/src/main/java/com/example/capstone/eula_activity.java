package com.example.capstone;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.HashMap;

public class eula_activity extends AppCompatActivity {

    private session_manager session;

    @Override
    protected void onCreate(Bundle savedInstanceState){
        super.onCreate(savedInstanceState);
        setContentView(R.layout.eula_activity);

        ActionBarUtils.hide(this);
        session = new session_manager(this);

        CheckBox cb_accept = findViewById(R.id.cb_accept);
        Button btn = findViewById(R.id.btn);

        cb_accept.setOnCheckedChangeListener((buttonView, isChecked) -> {
            btn.setEnabled(isChecked);
        });

        btn.setOnClickListener(view -> {
            if(cb_accept.isChecked()){
                saveDeviceInfo();
            } else {
                cb_accept.setError("Please accept the terms and conditions");
            }
        });
    }

    private void saveDeviceInfo() {
        String userId = getIntent().getStringExtra("userId");
        String googleID = getIntent().getStringExtra("googleID");

        if (userId == null) {
            Toast.makeText(this, "Error: missing user reference. Please sign in again.", Toast.LENGTH_LONG).show();
            return;
        }

        DatabaseReference usersRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                .getReference("users");

        // Look up the user record directly by key instead of relying on googleID,
        // which manual-signup users never have.
        usersRef.child(userId).addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (snapshot.exists()) {
                    HashMap<String, Object> updates = new HashMap<>();
                    updates.put("hasAccepted", true);
                    updates.put("deviceInfo", getDeviceInfo());
                    updates.put("timestamp", System.currentTimeMillis());

                    String email = snapshot.child("email").getValue(String.class);

                    snapshot.getRef().updateChildren(updates).addOnSuccessListener(aVoid -> {
                        // This is the fix: create the session now that EULA is accepted
                        session.loginSession(userId, email);

                        Intent intent = new Intent(eula_activity.this, main_activity.class);
                        startActivity(intent);
                        finish();
                    });
                } else {
                    Toast.makeText(eula_activity.this, "Error: User record not found.", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Toast.makeText(eula_activity.this, "DB Error: " + error.getMessage(), Toast.LENGTH_SHORT).show();
            }
        });
    }

    private HashMap<String, String> getDeviceInfo(){
        HashMap<String, String> deviceInfo = new HashMap<>();
        deviceInfo.put("Model", android.os.Build.MODEL);
        deviceInfo.put("Manufacturer", android.os.Build.MANUFACTURER);
        deviceInfo.put("SDK", String.valueOf(Build.VERSION.SDK_INT));
        return deviceInfo;
    }
}