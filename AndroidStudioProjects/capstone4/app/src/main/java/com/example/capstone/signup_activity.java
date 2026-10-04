package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;

import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;

public class signup_activity extends AppCompatActivity {

    private GoogleSignInClient signInClient;
    private FirebaseCon firebaseCon;

    private final ActivityResultLauncher<Intent> googleSignInLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() == RESULT_OK) {
                    Intent data = result.getData();
                    Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                    try {
                        GoogleSignInAccount account = task.getResult(ApiException.class);
                        if (account != null) {
                            String email = account.getEmail();
                            String googleID = account.getId();

                            // Register Google user via FirebaseCon callback
                            firebaseCon.registerUser(email, googleID, "google", new FirebaseCon.register_callback() {
                                @Override
                                public void onSuccess() {
                                    Toast.makeText(signup_activity.this, "Account created! Please sign in.", Toast.LENGTH_SHORT).show();
                                    Intent intent = new Intent(signup_activity.this, signin_activity.class);
                                    startActivity(intent);
                                    finish();
                                }

                                @Override
                                public void onFailure(String message) {
                                    Toast.makeText(signup_activity.this, message, Toast.LENGTH_LONG).show();
                                }
                            });
                        }
                    } catch (ApiException e) {
                        Log.e("Google Sign In", "Error status code: " + e.getStatusCode());
                        Toast.makeText(this, "Google sign in failed", Toast.LENGTH_SHORT).show();
                    }
                }
            }
    );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.signup_activity);

        firebaseCon = new FirebaseCon();
        ActionBarUtils.hide(this);

        // Configure Google Sign-In options
        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
                .requestIdToken("505877085448-poge33nu0gkoo4ji7dl8ic3004dsi29c.apps.googleusercontent.com")
                .build();

        signInClient = GoogleSignIn.getClient(this, gso);

        // UI Element Bindings
        Button btnSignUp = findViewById(R.id.btn_signup);
        Button btnGoogle = findViewById(R.id.btn_google);
        EditText etMail = findViewById(R.id.et_email);
        EditText etPassword = findViewById(R.id.et_passwordt1);
        EditText etPasswordConfirm = findViewById(R.id.et_passwordt2);
        TextView hyperlink = findViewById(R.id.hyperlink);

        // Manual Registration Handler
        btnSignUp.setOnClickListener(v -> {
            String email = etMail.getText().toString().trim();
            String password = etPassword.getText().toString().trim();
            String confirmPassword = etPasswordConfirm.getText().toString().trim();

            if (email.isEmpty() || password.isEmpty() || confirmPassword.isEmpty()) {
                Toast.makeText(this, "Please fill in all fields", Toast.LENGTH_SHORT).show();
                return;
            }

            if (password.length() < 8) {
                etPassword.setError("Password must be at least 8 characters long");
                return;
            }

            if (!password.equals(confirmPassword)) {
                etPasswordConfirm.setError("Passwords do not match");
                return;
            }

            // Register manual user with Firebase duplicate check callback
            firebaseCon.registerUser(email, password, "manual", new FirebaseCon.register_callback() {
                @Override
                public void onSuccess() {
                    Toast.makeText(signup_activity.this, "Account created successfully!", Toast.LENGTH_SHORT).show();
                    Intent intent = new Intent(signup_activity.this, signin_activity.class);
                    startActivity(intent);
                    finish();
                }

                @Override
                public void onFailure(String message) {
                    // Displays duplicate email error or connection failure
                    Toast.makeText(signup_activity.this, message, Toast.LENGTH_LONG).show();
                }
            });
        });

        // Google Sign-Up trigger
        btnGoogle.setOnClickListener(view -> {
            Intent signInIntent = signInClient.getSignInIntent();
            googleSignInLauncher.launch(signInIntent);
        });

        // Redirect back to sign in
        hyperlink.setOnClickListener(view -> {
            Intent intent = new Intent(this, signin_activity.class);
            startActivity(intent);
            finish();
        });
    }
}