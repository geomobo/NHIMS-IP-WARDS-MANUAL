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
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import org.mindrot.jbcrypt.BCrypt;

public class signin_activity extends AppCompatActivity {

    private session_manager sm;
    private FirebaseCon firebaseCon;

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
        firebaseCon = new FirebaseCon();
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
            DatabaseReference root = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/").getReference("users");

            if (mail.isEmpty() || password.isEmpty()) {
                Toast.makeText(this, "Please fill all the fields", Toast.LENGTH_SHORT).show();
                return;
            }

            root.orderByChild("email").equalTo(mail).addListenerForSingleValueEvent(new ValueEventListener() {
                @Override
                public void onDataChange(@NonNull DataSnapshot snapshot) {
                    if (snapshot.exists()) {
                        for (DataSnapshot ds : snapshot.getChildren()) {
                            String provider = ds.child("provider").getValue(String.class);

                            // Check if account was created via Google
                            if ("google".equals(provider)) {
                                Toast.makeText(signin_activity.this, "This email is registered via Google. Please sign in with Google.", Toast.LENGTH_LONG).show();
                                return;
                            }

                            String db_hash = ds.child("password").getValue(String.class);

                            if (db_hash != null && BCrypt.checkpw(password, db_hash)) {
                                Boolean hasAccepted = ds.child("hasAccepted").getValue(Boolean.class);
                                String userId = ds.getKey();

                                if (hasAccepted != null && hasAccepted) {
                                    // CHECK FOR 2FA
                                    Boolean is2FAEnabled = ds.child("twoFactorEnabled").getValue(Boolean.class);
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
                                return;
                            }
                        }
                        Toast.makeText(signin_activity.this, "Invalid password", Toast.LENGTH_SHORT).show();
                    } else {
                        Toast.makeText(signin_activity.this, "User does not exist", Toast.LENGTH_SHORT).show();
                    }
                }

                @Override
                public void onCancelled(@NonNull DatabaseError error) {
                    Log.e("ERROR", error.getMessage());
                }
            });
        });

        // GOOGLE SIGN IN INITIATION
        btn_google.setOnClickListener(view -> {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                    .requestEmail()
                    .requestIdToken("505877085448-d79b860irqedavs4591n7aegolhplmb2.apps.googleusercontent.com")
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
        String googleID = account.getId();
        String email = account.getEmail();

        DatabaseReference usersRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                .getReference("users");

        // Search by EMAIL first to detect duplicate manual registrations
        usersRef.orderByChild("email").equalTo(email).addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (snapshot.exists()) {
                    for (DataSnapshot ds : snapshot.getChildren()) {
                        String provider = ds.child("provider").getValue(String.class);

                        // Prevent login if this email was originally created with password credentials
                        if ("manual".equals(provider)) {
                            Toast.makeText(signin_activity.this, "This email is registered with a password. Please sign in using your email and password.", Toast.LENGTH_LONG).show();
                            return;
                        }

                        // Existing Google User -> Proceed
                        Boolean hasAccepted = ds.child("hasAccepted").getValue(Boolean.class);
                        String userId = ds.getKey();

                        if (hasAccepted != null && hasAccepted) {
                            // CHECK FOR 2FA
                            Boolean is2FAEnabled = ds.child("twoFactorEnabled").getValue(Boolean.class);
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
                            intent.putExtra("googleID", googleID);
                            startActivity(intent);
                        }
                        finish();
                    }
                } else {
                    // New User -> Register via FirebaseCon using Callback
                    firebaseCon.registerUser(email, googleID, "google", new FirebaseCon.register_callback() {
                        @Override
                        public void onSuccess() {
                            // Query once more to get the newly created user ID
                            usersRef.orderByChild("email").equalTo(email).addListenerForSingleValueEvent(new ValueEventListener() {
                                @Override
                                public void onDataChange(@NonNull DataSnapshot newSnap) {
                                    for (DataSnapshot ds : newSnap.getChildren()) {
                                        Intent intent = new Intent(signin_activity.this, eula_activity.class);
                                        intent.putExtra("userId", ds.getKey());
                                        intent.putExtra("googleID", googleID);
                                        startActivity(intent);
                                        finish();
                                    }
                                }

                                @Override
                                public void onCancelled(@NonNull DatabaseError error) {}
                            });
                        }

                        @Override
                        public void onFailure(String message) {
                            Toast.makeText(signin_activity.this, message, Toast.LENGTH_SHORT).show();
                        }
                    });
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Log.e("DATABASE_ERROR", error.getMessage());
            }
        });
    }
}