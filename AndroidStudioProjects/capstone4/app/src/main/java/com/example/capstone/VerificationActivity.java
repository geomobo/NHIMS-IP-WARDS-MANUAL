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

import java.security.SecureRandom;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class VerificationActivity extends AppCompatActivity {

    private static final String TAG = "EMAILJS_DEBUG";
    private static final String EMAILJS_URL = "https://api.emailjs.com/api/v1.0/email/send";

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
        Log.d(TAG, "Generating verification code for: " + email);

        int number = secureRandom.nextInt(1000000);
        String code = String.format("%06d", number);

        userRef.child("verificationCode")
                .setValue(code)
                .addOnSuccessListener(aVoid -> {
                    Log.d(TAG, "Code saved successfully to Firebase.");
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

                if (TextUtils.isEmpty(serviceId)) {
                    throw new Exception("EMAILJS_SERVICE_ID is empty.");
                }
                if (TextUtils.isEmpty(templateId)) {
                    throw new Exception("EMAILJS_TEMPLATE_ID is empty.");
                }
                if (TextUtils.isEmpty(publicKey)) {
                    throw new Exception("EMAILJS_PUBLIC_KEY is empty.");
                }
                if (TextUtils.isEmpty(privateKey)) {
                    throw new Exception("EMAILJS_PRIVATE_KEY is empty.");
                }

                JSONObject payload = new JSONObject();
                payload.put("service_id", serviceId);
                payload.put("template_id", templateId);
                payload.put("user_id", publicKey);

                // Required when EmailJS API access is in strict mode.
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
                    int statusCode = response.code();
                    boolean success = response.isSuccessful();
                    String responseBody = response.body() != null
                            ? response.body().string()
                            : "No response body";

                    Log.d(TAG, "HTTP Status: " + statusCode);
                    Log.d(TAG, "Response: " + responseBody);

                    runOnUiThread(() -> {
                        if (success) {
                            Toast.makeText(
                                    VerificationActivity.this,
                                    "Security code sent to your email!",
                                    Toast.LENGTH_SHORT
                            ).show();
                        } else {
                            Log.e(TAG, "EmailJS failed. Status: " + statusCode + " | Body: " + responseBody);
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

        userRef.child("verificationCode")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        String correctCode = snapshot.getValue(String.class);

                        if (correctCode != null && input.equals(correctCode)) {
                            userRef.child("verificationCode").removeValue();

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
                            Toast.makeText(
                                    VerificationActivity.this,
                                    "Invalid verification code",
                                    Toast.LENGTH_SHORT
                            ).show();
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