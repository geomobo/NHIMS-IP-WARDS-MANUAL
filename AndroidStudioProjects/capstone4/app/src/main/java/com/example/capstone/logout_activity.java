package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;

import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.database.FirebaseDatabase;

public class logout_activity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Automatically perform logout when activity starts
        logout();
    }

    private void logout() {
        //Disconnect Realtime Database listener state
        FirebaseDatabase.getInstance().goOffline();

        //Sign out from Firebase Auth
        FirebaseAuth.getInstance().signOut();

        session_manager sm = new session_manager(this);
        sm.logout();

        // Navigate back to signin_activity and clear backstack
        Intent intent = new Intent(logout_activity.this, signin_activity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        startActivity(intent);
        finish();
    }
}