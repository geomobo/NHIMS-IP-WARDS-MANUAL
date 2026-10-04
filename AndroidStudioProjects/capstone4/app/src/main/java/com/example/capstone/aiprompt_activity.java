package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import java.util.ArrayList;
import java.util.List;

public class aiprompt_activity extends AppCompatActivity {

    // View References
    private TextView tvSelectedReference;
    private TextView tvSelectedVerseText;
    private EditText etPrompt;
    private TextView tvCharCount;
    private Button btnGenerate;

    // Engagement Options
    private CheckBox chkPoll, chkQuiz, chkOpenEnded;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.aiprompt_activity);

        // Hide action bar safely
        getWindow().getDecorView().post(() -> ActionBarUtils.hide(aiprompt_activity.this));

        // Connect UI elements from XML
        tvSelectedReference = findViewById(R.id.textVerseRef);
        tvSelectedVerseText = findViewById(R.id.textVerseBody);
        etPrompt = findViewById(R.id.editPrompt);
        tvCharCount = findViewById(R.id.textCharCount);
        btnGenerate = findViewById(R.id.btnGenerate);

        chkPoll = findViewById(R.id.chkPoll);
        chkQuiz = findViewById(R.id.chkQuiz);
        chkOpenEnded = findViewById(R.id.chkOpenEnded);

        Nav_handler.nav(this, "home");

        // Setup character counter
        setupCharacterCounter();

        // Retrieve selected scripture
        if (getIntent() != null) {
            String selectedREF = getIntent().getStringExtra("Reference");
            String selectedVERSE = getIntent().getStringExtra("Text");

            if (selectedREF != null && selectedVERSE != null) {
                tvSelectedReference.setText(selectedREF);
                tvSelectedVerseText.setText(selectedVERSE);
            }
        }

        // Delegate execution to LoadingActivity
        btnGenerate.setOnClickListener(v -> prompt_handler());
    }

    private void setupCharacterCounter() {
        etPrompt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                tvCharCount.setText(s.length() + "/200");
            }

            @Override
            public void afterTextChanged(Editable s) {}
        });
    }

    public void prompt_handler() {
        String userPrompt = etPrompt.getText().toString().trim();
        String reference = tvSelectedReference.getText().toString().trim();
        String verseText = tvSelectedVerseText.getText().toString().trim();

        // Check individual engagement states
        boolean hasPolls = chkPoll.isChecked();
        boolean hasQuiz = chkQuiz.isChecked();
        boolean hasOpenEnded = chkOpenEnded.isChecked();

        // Collect checked options
        List<String> selectedEngagements = new ArrayList<>();
        if (hasPolls) selectedEngagements.add("Polls");
        if (hasQuiz) selectedEngagements.add("Quizzes");
        if (hasOpenEnded) selectedEngagements.add("Open-Ended Questions");

        // Validate user picks at least one activity type
        if (selectedEngagements.isEmpty()) {
            Toast.makeText(this, "Please select at least one engagement type!", Toast.LENGTH_SHORT).show();
            return;
        }

        // Build comma-separated summary
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < selectedEngagements.size(); i++) {
            sb.append(selectedEngagements.get(i));
            if (i < selectedEngagements.size() - 1) sb.append(", ");
        }

        // Pass selection configuration to LoadingActivity
        Intent intent = new Intent(aiprompt_activity.this, loading_activity.class);
        intent.putExtra("Reference", reference);
        intent.putExtra("Verse", verseText);
        intent.putExtra("Prompt", userPrompt);
        intent.putExtra("Engagements", sb.toString());
        intent.putExtra("HasPolls", hasPolls);
        intent.putExtra("HasQuiz", hasQuiz);
        intent.putExtra("HasOpenEnded", hasOpenEnded);

        startActivity(intent);
    }
}