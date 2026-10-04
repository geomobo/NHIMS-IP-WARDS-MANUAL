package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;

import androidx.appcompat.app.AppCompatActivity;

public class landingpage_activity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState){
        super.onCreate(savedInstanceState);
        setContentView(R.layout.landingpage_activity);

        ActionBarUtils.hide(this);

        Button btn;

        btn = findViewById(R.id.btn);
        btn.setOnClickListener(view -> {
            Intent intent = new Intent(this, signup_activity.class);
            startActivity(intent);
        });

    }
}
