package com.example.capstone;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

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
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.HashMap;

public class signin_activity extends AppCompatActivity {

    private session_manager sm;

    private final ActivityResultLauncher<Intent> googleSignInlauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getResultCode() == RESULT_OK) {
                    Intent data = result.getData();
                    Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                    try {
                        GoogleSignInAccount account = task.getResult(ApiException.class);
                        if (account != null) {
                            handleGoogleSignIn(account);
                        }
                    } catch (Exception e) {
                        Log.e("ERROR", e.getMessage());
                    }
                }
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.sign_in_activity);

        sm = new session_manager(this);
        ActionBarUtils.hide(this);

        if (sm.isloggedin()) {
            Intent intent = new Intent(signin_activity.this, main_activity.class);
            startActivity(intent);
            finish();
            return;
        }

        EditText et_mail = findViewById(R.id.et_mail);
        EditText et_password = findViewById(R.id.et_password);
        Button btn_signin = findViewById(R.id.btn_signin);
        Button btn_google = findViewById(R.id.btn_google);
        TextView hyperlink = findViewById(R.id.hyperlink);

        // MANUAL EMAIL + PASSWORD SIGN IN
        btn_signin.setOnClickListener(view -> {
            String mail = et_mail.getText().toString().trim();
            String password = et_password.getText().toString().trim();

            if (mail.isEmpty() || password.isEmpty()) {
                Toast.makeText(this, "Please fill all the fields", Toast.LENGTH_SHORT).show();
                return;
            }

            FirebaseAuth.getInstance().signInWithEmailAndPassword(mail, password)
                    .addOnCompleteListener(this, task -> {
                        if (task.isSuccessful() && FirebaseAuth.getInstance().getCurrentUser() != null) {
                            String userId = FirebaseAuth.getInstance().getCurrentUser().getUid();

                            DatabaseReference userRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                                    .getReference("users").child(userId);

                            userRef.addListenerForSingleValueEvent(new ValueEventListener() {
                                @Override
                                public void onDataChange(@NonNull DataSnapshot snapshot) {
                                    if (snapshot.exists()) {
                                        Boolean hasAccepted = snapshot.child("hasAccepted").getValue(Boolean.class);
                                        Boolean is2FAEnabled = snapshot.child("twoFactorEnabled").getValue(Boolean.class);

                                        if (hasAccepted != null && hasAccepted) {
                                            if (is2FAEnabled != null && is2FAEnabled) {
                                                Intent intent = new Intent(signin_activity.this, VerificationActivity.class);
                                                intent.putExtra("userId", userId);
                                                intent.putExtra("email", mail);
                                                startActivity(intent);
                                            } else {
                                                sm.loginSession(userId, mail);
                                                Intent intent = new Intent(signin_activity.this, main_activity.class);
                                                startActivity(intent);
                                            }
                                            finish();
                                        } else {
                                            Intent intent = new Intent(signin_activity.this, eula_activity.class);
                                            intent.putExtra("userId", userId);
                                            startActivity(intent);
                                            finish();
                                        }
                                    } else {
                                        HashMap<String, Object> userMap = new HashMap<>();
                                        userMap.put("userID", userId);
                                        userMap.put("email", mail);
                                        userMap.put("provider", "manual");
                                        userMap.put("hasAccepted", false);

                                        userRef.setValue(userMap).addOnSuccessListener(aVoid -> {
                                            Intent intent = new Intent(signin_activity.this, eula_activity.class);
                                            intent.putExtra("userId", userId);
                                            startActivity(intent);
                                            finish();
                                        });
                                    }
                                }

                                @Override
                                public void onCancelled(@NonNull DatabaseError error) {
                                    Log.e("ERROR", error.getMessage());
                                }
                            });
                        } else {
                            String errorMsg = task.getException() != null ? task.getException().getMessage() : "Authentication failed";
                            Toast.makeText(signin_activity.this, errorMsg, Toast.LENGTH_SHORT).show();
                        }
                    });
        });

        // GOOGLE SIGN IN INITIATION
        btn_google.setOnClickListener(view -> {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                    .requestEmail()
                    .requestIdToken(getString(R.string.default_web_client_id))
                    .build();

            GoogleSignInClient signInClient = GoogleSignIn.getClient(this, gso);
            Intent signInIntent = signInClient.getSignInIntent();
            googleSignInlauncher.launch(signInIntent);
        });

        hyperlink.setOnClickListener(view -> {
            Intent intent = new Intent(this, signup_activity.class);
            startActivity(intent);
        });
    }

    // GOOGLE SIGN IN RESPONSE HANDLER
    public void handleGoogleSignIn(GoogleSignInAccount account) {
        String idToken = account.getIdToken();
        if (idToken == null) {
            Toast.makeText(this, "Failed to retrieve Google authentication token", Toast.LENGTH_SHORT).show();
            return;
        }

        AuthCredential credential = GoogleAuthProvider.getCredential(idToken, null);
        FirebaseAuth.getInstance().signInWithCredential(credential)
                .addOnCompleteListener(this, task -> {
                    if (task.isSuccessful() && FirebaseAuth.getInstance().getCurrentUser() != null) {
                        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
                        String userId = user.getUid();
                        String email = user.getEmail() != null ? user.getEmail() : account.getEmail();

                        DatabaseReference userRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                                .getReference("users").child(userId);

                        userRef.addListenerForSingleValueEvent(new ValueEventListener() {
                            @Override
                            public void onDataChange(@NonNull DataSnapshot snapshot) {
                                if (snapshot.exists()) {
                                    Boolean hasAccepted = snapshot.child("hasAccepted").getValue(Boolean.class);
                                    Boolean is2FAEnabled = snapshot.child("twoFactorEnabled").getValue(Boolean.class);

                                    if (hasAccepted != null && hasAccepted) {
                                        if (is2FAEnabled != null && is2FAEnabled) {
                                            Intent intent = new Intent(signin_activity.this, VerificationActivity.class);
                                            intent.putExtra("userId", userId);
                                            intent.putExtra("email", email);
                                            startActivity(intent);
                                        } else {
                                            sm.loginSession(userId, email);
                                            startActivity(new Intent(signin_activity.this, main_activity.class));
                                        }
                                    } else {
                                        Intent intent = new Intent(signin_activity.this, eula_activity.class);
                                        intent.putExtra("userId", userId);
                                        intent.putExtra("googleID", account.getId());
                                        startActivity(intent);
                                    }
                                    finish();
                                } else {
                                    HashMap<String, Object> userMap = new HashMap<>();
                                    userMap.put("userID", userId);
                                    userMap.put("email", email);
                                    userMap.put("provider", "google");
                                    userMap.put("googleID", account.getId());
                                    userMap.put("hasAccepted", false);

                                    userRef.setValue(userMap).addOnSuccessListener(aVoid -> {
                                        Intent intent = new Intent(signin_activity.this, eula_activity.class);
                                        intent.putExtra("userId", userId);
                                        intent.putExtra("googleID", account.getId());
                                        startActivity(intent);
                                        finish();
                                    });
                                }
                            }

                            @Override
                            public void onCancelled(@NonNull DatabaseError error) {
                                Log.e("DATABASE_ERROR", error.getMessage());
                            }
                        });
                    } else {
                        String errorMsg = task.getException() != null ? task.getException().getMessage() : "Google Authentication failed";
                        Toast.makeText(signin_activity.this, errorMsg, Toast.LENGTH_SHORT).show();
                    }
                });
    }
}