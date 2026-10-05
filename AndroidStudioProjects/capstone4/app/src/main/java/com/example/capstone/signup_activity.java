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
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.ValueEventListener;

import java.util.HashMap;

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
                        if (account != null && account.getIdToken() != null) {
                            String email = account.getEmail();
                            String googleID = account.getId();

                            AuthCredential credential = GoogleAuthProvider.getCredential(account.getIdToken(), null);
                            FirebaseAuth.getInstance().signInWithCredential(credential)
                                    .addOnCompleteListener(this, authTask -> {
                                        if (authTask.isSuccessful() && FirebaseAuth.getInstance().getCurrentUser() != null) {
                                            FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
                                            String uid = user.getUid();

                                            DatabaseReference userRef = firebaseCon.getRootRef().child("users").child(uid);
                                            userRef.addListenerForSingleValueEvent(new ValueEventListener() {
                                                @Override
                                                public void onDataChange(@NonNull DataSnapshot snapshot) {
                                                    if (!snapshot.exists()) {
                                                        HashMap<String, Object> userMap = new HashMap<>();
                                                        userMap.put("userID", uid);
                                                        userMap.put("email", email);
                                                        userMap.put("provider", "google");
                                                        userMap.put("googleID", googleID);
                                                        userMap.put("hasAccepted", false);

                                                        userRef.setValue(userMap).addOnSuccessListener(aVoid -> {
                                                            Intent intent = new Intent(signup_activity.this, eula_activity.class);
                                                            intent.putExtra("userId", uid);
                                                            intent.putExtra("googleID", googleID);
                                                            startActivity(intent);
                                                            finish();
                                                        });
                                                    } else {
                                                        Boolean hasAccepted = snapshot.child("hasAccepted").getValue(Boolean.class);
                                                        if (hasAccepted != null && hasAccepted) {
                                                            session_manager sm = new session_manager(signup_activity.this);
                                                            sm.loginSession(uid, email);
                                                            Intent intent = new Intent(signup_activity.this, main_activity.class);
                                                            startActivity(intent);
                                                        } else {
                                                            Intent intent = new Intent(signup_activity.this, eula_activity.class);
                                                            intent.putExtra("userId", uid);
                                                            intent.putExtra("googleID", googleID);
                                                            startActivity(intent);
                                                        }
                                                        finish();
                                                    }
                                                }

                                                @Override
                                                public void onCancelled(@NonNull DatabaseError error) {
                                                    Toast.makeText(signup_activity.this, error.getMessage(), Toast.LENGTH_SHORT).show();
                                                }
                                            });
                                        } else {
                                            String err = authTask.getException() != null ? authTask.getException().getMessage() : "Google sign in failed";
                                            Toast.makeText(signup_activity.this, err, Toast.LENGTH_SHORT).show();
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
                .requestIdToken(getString(R.string.default_web_client_id))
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