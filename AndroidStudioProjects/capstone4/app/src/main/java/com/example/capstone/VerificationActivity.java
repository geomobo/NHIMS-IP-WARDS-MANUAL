package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.ValueEventListener;

import org.json.JSONObject;
import org.mindrot.jbcrypt.BCrypt;

import java.security.SecureRandom;
import java.util.HashMap;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class VerificationActivity extends AppCompatActivity {

    private static final String TAG = "EMAILJS_DEBUG";
    private static final String EMAILJS_URL = "https://api.emailjs.com/api/v1.0/email/send";

    private static final long CODE_EXPIRATION_MS = 5 * 60 * 1000L; // 5 minutes
    private static final int MAX_ATTEMPTS = 5;

    private EditText etCode;
    private Button btnVerify;
    private TextView btnResend;

    private String userId;
    private String email;

    private DatabaseReference userRef;
    private session_manager sm;
    private FirebaseCon firebaseCon;

    private final SecureRandom secureRandom = new SecureRandom();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.verification_activity);

        ActionBarUtils.hide(this);

        sm = new session_manager(this);
        firebaseCon = new FirebaseCon();

        userId = getIntent().getStringExtra("userId");
        email = getIntent().getStringExtra("email");

        if (TextUtils.isEmpty(userId) || TextUtils.isEmpty(email)) {
            Toast.makeText(this, "Missing user information.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        userRef = firebaseCon.getRootRef().child("users").child(userId);

        etCode = findViewById(R.id.etVerificationCode);
        btnVerify = findViewById(R.id.btnVerify);
        btnResend = findViewById(R.id.btnResendCode);

        btnVerify.setOnClickListener(v -> verifyCode());
        btnResend.setOnClickListener(v -> generateAndSendCode());

        generateAndSendCode();
    }

    private void generateAndSendCode() {
        Log.d(TAG, "Generating secure 2FA code for: " + email);

        int number = secureRandom.nextInt(1000000);
        String code = String.format("%06d", number);

        // Securely hash 2FA code with BCrypt so plain text is NEVER stored in database
        String hashedCode = BCrypt.hashpw(code, BCrypt.gensalt(10));

        HashMap<String, Object> verifyData = new HashMap<>();
        verifyData.put("codeHash", hashedCode);
        verifyData.put("createdAt", System.currentTimeMillis());
        verifyData.put("attempts", 0);

        userRef.child("verificationData")
                .setValue(verifyData)
                .addOnSuccessListener(aVoid -> {
                    Log.d(TAG, "Hashed 2FA code saved to Firebase.");
                    sendEmailAutomated(email, code);
                })
                .addOnFailureListener(e -> {
                    Log.e(TAG, "Failed to save verification code.", e);
                    Toast.makeText(
                            VerificationActivity.this,
                            "Failed to save verification code.",
                            Toast.LENGTH_SHORT
                    ).show();
                });
    }

    private void sendEmailAutomated(String recipientEmail, String code) {
        new Thread(() -> {
            OkHttpClient client = new OkHttpClient();

            try {
                String serviceId = BuildConfig.EMAILJS_SERVICE_ID;
                String templateId = BuildConfig.EMAILJS_TEMPLATE_ID;
                String publicKey = BuildConfig.EMAILJS_PUBLIC_KEY;
                String privateKey = BuildConfig.EMAILJS_PRIVATE_KEY;

                if (TextUtils.isEmpty(serviceId) || TextUtils.isEmpty(templateId) ||
                        TextUtils.isEmpty(publicKey) || TextUtils.isEmpty(privateKey)) {
                    throw new Exception("Email service credentials not configured.");
                }

                JSONObject payload = new JSONObject();
                payload.put("service_id", serviceId);
                payload.put("template_id", templateId);
                payload.put("user_id", publicKey);
                payload.put("accessToken", privateKey);

                JSONObject templateParams = new JSONObject();
                templateParams.put("to_email", recipientEmail);
                templateParams.put("code", code);

                payload.put("template_params", templateParams);

                RequestBody body = RequestBody.create(
                        payload.toString(),
                        MediaType.parse("application/json; charset=utf-8")
                );

                Request request = new Request.Builder()
                        .url(EMAILJS_URL)
                        .post(body)
                        .addHeader("Content-Type", "application/json")
                        .build();

                try (Response response = client.newCall(request).execute()) {
                    boolean success = response.isSuccessful();

                    runOnUiThread(() -> {
                        if (success) {
                            Toast.makeText(
                                    VerificationActivity.this,
                                    "Security code sent to your email!",
                                    Toast.LENGTH_SHORT
                            ).show();
                        } else {
                            Toast.makeText(
                                    VerificationActivity.this,
                                    "Failed to send verification code.",
                                    Toast.LENGTH_LONG
                            ).show();
                        }
                    });
                }

            } catch (Exception e) {
                Log.e(TAG, "EmailJS Exception: " + e.getMessage(), e);
                runOnUiThread(() -> Toast.makeText(
                        VerificationActivity.this,
                        "Error sending verification email.",
                        Toast.LENGTH_LONG
                ).show());
            }

        }).start();
    }

    private void verifyCode() {
        String input = etCode.getText().toString().trim();

        if (input.isEmpty()) {
            etCode.setError("Enter the verification code.");
            return;
        }

        if (input.length() != 6) {
            etCode.setError("Code must be 6 digits.");
            return;
        }

        userRef.child("verificationData")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (!snapshot.exists()) {
                            Toast.makeText(VerificationActivity.this, "No active verification code found. Please resend.", Toast.LENGTH_SHORT).show();
                            return;
                        }

                        String hashedCode = snapshot.child("codeHash").getValue(String.class);
                        Long createdAt = snapshot.child("createdAt").getValue(Long.class);
                        Integer attemptsObj = snapshot.child("attempts").getValue(Integer.class);
                        int attempts = attemptsObj != null ? attemptsObj : 0;

                        // 1. Expiration Check (5 minutes)
                        if (createdAt == null || (System.currentTimeMillis() - createdAt > CODE_EXPIRATION_MS)) {
                            userRef.child("verificationData").removeValue();
                            Toast.makeText(VerificationActivity.this, "Verification code expired. Please resend a new code.", Toast.LENGTH_LONG).show();
                            return;
                        }

                        // 2. Brute-force Prevention (max 5 attempts)
                        if (attempts >= MAX_ATTEMPTS) {
                            userRef.child("verificationData").removeValue();
                            Toast.makeText(VerificationActivity.this, "Too many failed attempts. Code invalidated.", Toast.LENGTH_LONG).show();
                            return;
                        }

                        // 3. BCrypt Hash Comparison
                        if (hashedCode != null && BCrypt.checkpw(input, hashedCode)) {
                            userRef.child("verificationData").removeValue();

                            sm.loginSession(userId, email);

                            Intent intent = new Intent(
                                    VerificationActivity.this,
                                    main_activity.class
                            );
                            intent.setFlags(
                                    Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK
                            );

                            startActivity(intent);
                            finish();
                        } else {
                            int newAttempts = attempts + 1;
                            userRef.child("verificationData").child("attempts").setValue(newAttempts);

                            int remaining = MAX_ATTEMPTS - newAttempts;
                            if (remaining > 0) {
                                Toast.makeText(VerificationActivity.this, "Invalid code. " + remaining + " attempts remaining.", Toast.LENGTH_SHORT).show();
                            } else {
                                userRef.child("verificationData").removeValue();
                                Toast.makeText(VerificationActivity.this, "Too many failed attempts. Code invalidated.", Toast.LENGTH_LONG).show();
                            }
                        }
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        Log.e(TAG, "Firebase verification error: " + error.getMessage());
                        Toast.makeText(
                                VerificationActivity.this,
                                "Verification failed.",
                                Toast.LENGTH_SHORT
                        ).show();
                    }
                });
    }
}