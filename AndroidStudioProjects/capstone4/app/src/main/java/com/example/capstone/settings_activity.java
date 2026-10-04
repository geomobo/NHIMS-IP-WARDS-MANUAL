package com.example.capstone;

import android.os.Bundle;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Switch;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;

public class settings_activity extends AppCompatActivity {

    private EditText etUsername;
    private Button btnSave;
    private Switch switch2FA;
    private session_manager session;
    private DatabaseReference userRef;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.settings_activity);

        ActionBarUtils.hide(this);
        Nav_handler.nav(this, "settings");

        session = new session_manager(this);
        String userId = session.getUserID();

        if (userId == null) {
            Toast.makeText(this, "Session error", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        userRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                .getReference("users").child(userId);

        etUsername = findViewById(R.id.etSettingsUsername);
        btnSave = findViewById(R.id.btnSaveUsername);
        switch2FA = findViewById(R.id.switch2FA);

        // Load current data from session
        etUsername.setText(session.getUsername());

        // Load 2FA status from Firebase (Simulated/Planned property)
        userRef.child("twoFactorEnabled").get().addOnSuccessListener(snapshot -> {
            if (snapshot.exists()) {
                Boolean isEnabled = snapshot.getValue(Boolean.class);
                switch2FA.setChecked(isEnabled != null && isEnabled);
            }
        });

        btnSave.setOnClickListener(v -> {
            String newName = etUsername.getText().toString().trim();
            if (newName.isEmpty()) return;

            userRef.child("username").setValue(newName).addOnSuccessListener(aVoid -> {
                session.loginSession(userId, newName); // Update local session
                Toast.makeText(this, "Username updated!", Toast.LENGTH_SHORT).show();
            });
        });

        switch2FA.setOnCheckedChangeListener((buttonView, isChecked) -> {
            userRef.child("twoFactorEnabled").setValue(isChecked).addOnSuccessListener(aVoid -> {
                String status = isChecked ? "enabled" : "disabled";
                Toast.makeText(this, "2FA " + status, Toast.LENGTH_SHORT).show();
            });
        });
    }
}