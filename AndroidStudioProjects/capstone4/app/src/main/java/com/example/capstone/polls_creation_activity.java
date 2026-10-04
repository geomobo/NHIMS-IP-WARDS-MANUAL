package com.example.capstone;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.res.ResourcesCompat;

import com.google.android.material.button.MaterialButton;

import java.util.ArrayList;
import java.util.List;

public class polls_creation_activity extends AppCompatActivity {

    private LinearLayout optionsContainer;
    private MaterialButton btnAddOption;
    private MaterialButton btnPublish;
    private EditText etQuestion;
    private TextView tvCharCount;

    private int pollsCount = 0;
    private String roomCode;
    private String userRole;
    private String currentSelectedVote = "";

    private FirebaseCon firebaseCon;
    private session_manager session;

    // Border colors for options list
    private final String[] coloredBorder = {
            "#197dac",
            "#ea455d",
            "#185e55",
            "#000000",
            "#0d6054",
            "#086256"
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.polls_activity);

        getWindow().getDecorView().post(() -> ActionBarUtils.hide(polls_creation_activity.this));

        firebaseCon = new FirebaseCon();
        session = new session_manager(this);

        roomCode = getIntent().getStringExtra("roomCode");
        userRole = getIntent().getStringExtra("role");
        if (userRole == null) {
            userRole = "participants";
        }

        // Bind layout views
        optionsContainer = findViewById(R.id.options_container);
        btnAddOption = findViewById(R.id.btn_add_option);
        btnPublish = findViewById(R.id.btn_publish);
        etQuestion = findViewById(R.id.et_question);
        tvCharCount = findViewById(R.id.tv_char_count);

        Nav_handler.nav(this, "history");

        setupCharacterCounter();

        // Clear layout preview rows
        optionsContainer.removeAllViews();

        applyUserPrivileges();

        btnAddOption.setOnClickListener(v -> {
            if (pollsCount < 4) {
                addPolls("");
            } else {
                Toast.makeText(this, "Maximum of 4 choices allowed", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void setupCharacterCounter() {
        if (etQuestion != null && tvCharCount != null) {
            etQuestion.addTextChangedListener(new TextWatcher() {
                @Override
                public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

                @Override
                public void onTextChanged(CharSequence s, int start, int before, int count) {
                    tvCharCount.setText(s.length() + " / 200");
                }

                @Override
                public void afterTextChanged(Editable s) {}
            });
        }
    }

    private void applyUserPrivileges() {
        if ("host".equals(userRole)) {
            btnAddOption.setVisibility(View.VISIBLE);

            // Add initial empty fields for Host setup
            addPolls("");
            addPolls("");

            if (btnPublish != null) {
                btnPublish.setVisibility(View.VISIBLE);
                btnPublish.setText("PUBLISH POLL");
                btnPublish.setOnClickListener(v -> publishHostChoices());
            }

            listenForIncomingVotes();
        } else {
            // Participant View setup
            btnAddOption.setVisibility(View.GONE);

            // UI Adjustments for Participants
            TextView tvPollTitle = findViewById(R.id.tvPollTitle);
            TextView tvPollSubtitle = findViewById(R.id.tvPollSubtitle);
            TextView tvOptionsHint = findViewById(R.id.tvOptionsHint);

            if (tvPollTitle != null) tvPollTitle.setText("POLLS");
            if (tvPollSubtitle != null) tvPollSubtitle.setVisibility(View.GONE);
            if (tvOptionsHint != null) tvOptionsHint.setVisibility(View.GONE);

            if (etQuestion != null) {
                etQuestion.setFocusable(false);
                etQuestion.setEnabled(false);
            }

            if (btnPublish != null) {
                btnPublish.setVisibility(View.VISIBLE);
                btnPublish.setText("SUBMIT RESPONSE");
                btnPublish.setOnClickListener(v -> handleParticipantSubmission());
            }

            loadLivePollChoices();
            if (roomCode != null && etQuestion != null) {
                firebaseCon.listenForPollQuestion(roomCode, question -> etQuestion.setText(question));
            }
        }
    }

    private void publishHostChoices() {
        String question = etQuestion.getText().toString().trim();
        if (question.isEmpty()) {
            Toast.makeText(this, "Please enter a question first!", Toast.LENGTH_SHORT).show();
            return;
        }

        List<String> hostChoices = new ArrayList<>();
        for (int i = 0; i < optionsContainer.getChildCount(); i++) {
            LinearLayout row = (LinearLayout) optionsContainer.getChildAt(i);
            View inputView = row.getChildAt(1); // Option input is index 1
            if (inputView instanceof EditText) {
                String choiceText = ((EditText) inputView).getText().toString().trim();
                if (!choiceText.isEmpty()) {
                    hostChoices.add(choiceText);
                }
            }
        }

        if (hostChoices.size() < 2) {
            Toast.makeText(this, "Please provide at least two choices!", Toast.LENGTH_SHORT).show();
            return;
        }

        if (roomCode != null) {
            // Save question title first
            firebaseCon.savePollQuestion(roomCode, question);

            // Save poll options & jump to confirmation screen
            firebaseCon.savePollChoices(roomCode, hostChoices, new FirebaseCon.room_creation_callback() {
                @Override
                public void onSuccess(String publishedCode, String activityType) {
                    Toast.makeText(polls_creation_activity.this, "Poll published!", Toast.LENGTH_SHORT).show();

                    Intent intent = new Intent(polls_creation_activity.this, room_confirmation.class);
                    intent.putExtra("roomCode", publishedCode);
                    intent.putExtra("activityType", "polls");
                    intent.putExtra("role", "host");
                    startActivity(intent);
                    finish();
                }

                @Override
                public void onFailure(String message) {
                    Toast.makeText(polls_creation_activity.this, "Failed to publish: " + message, Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private void loadLivePollChoices() {
        if (roomCode == null) return;

        firebaseCon.listenForPollChoices(roomCode, new FirebaseCon.polls_choices_callback() {
            @Override
            public void onChoicesReceived(List<String> choices) {
                optionsContainer.removeAllViews();
                pollsCount = 0;
                for (String choice : choices) {
                    addPolls(choice);
                }
            }

            @Override
            public void onError(String message) {
                Toast.makeText(polls_creation_activity.this, "Error fetching poll choices: " + message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private String getParticipantId() {
        String loggedId = session.getUserID();
        if (loggedId != null && !loggedId.isEmpty()) return loggedId;

        String guestId = getSharedPreferences("AppPrefs", MODE_PRIVATE)
                .getString("PARTICIPANT_ID", null);
        if (guestId == null) {
            guestId = "user_" + java.util.UUID.randomUUID().toString().substring(0, 8);
            getSharedPreferences("AppPrefs", MODE_PRIVATE).edit()
                    .putString("PARTICIPANT_ID", guestId).apply();
        }
        return guestId;
    }

    private void handleParticipantSubmission() {
        if (currentSelectedVote.isEmpty()) {
            Toast.makeText(this, "Please select an option first!", Toast.LENGTH_SHORT).show();
            return;
        }

        String currentUID = getParticipantId();
        if (roomCode != null) {
            firebaseCon.submitResponse(roomCode, currentUID, currentSelectedVote);
            Toast.makeText(this, "Response submitted!", Toast.LENGTH_SHORT).show();
            disableInteractionMatrix();
        }
    }

    public void addPolls(String textChoice) {
        if (pollsCount >= 4) return;

        pollsCount++;
        String colorHex = coloredBorder[(pollsCount - 1) % coloredBorder.length];

        // Container row layout
        LinearLayout optionRow = new LinearLayout(this);
        optionRow.setOrientation(LinearLayout.HORIZONTAL);
        optionRow.setGravity(Gravity.CENTER_VERTICAL);

        LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dpToPx(48)
        );
        rowParams.setMargins(0, 0, 0, dpToPx(10));
        optionRow.setLayoutParams(rowParams);
        optionRow.setBackground(getDynamicBorder(colorHex));
        optionRow.setPadding(dpToPx(6), dpToPx(4), dpToPx(12), dpToPx(4));

        // Option index badge
        TextView badge = new TextView(this);
        LinearLayout.LayoutParams badgeParams = new LinearLayout.LayoutParams(dpToPx(36), ViewGroup.LayoutParams.MATCH_PARENT);
        badge.setLayoutParams(badgeParams);
        badge.setGravity(Gravity.CENTER);
        badge.setText(String.valueOf(pollsCount));
        badge.setTextColor(Color.parseColor(colorHex));
        badge.setTypeface(null, Typeface.BOLD);

        // Dynamic text field (EditText for host edit, TextView for voter view)
        TextView choiceField;
        if ("host".equals(userRole)) {
            choiceField = new EditText(this);
            ((EditText) choiceField).setHint("Option " + pollsCount);
            choiceField.setText(textChoice);
        } else {
            choiceField = new TextView(this);
            choiceField.setText(textChoice);
            choiceField.setFocusable(false);
            choiceField.setCursorVisible(false);
        }

        try {
            Typeface typeFace = ResourcesCompat.getFont(this, R.font.tilt_neon);
            if (typeFace != null) {
                choiceField.setTypeface(typeFace);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }

        LinearLayout.LayoutParams fieldParams = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.0f);
        fieldParams.setMargins(dpToPx(8), 0, 0, 0);
        choiceField.setLayoutParams(fieldParams);
        choiceField.setBackground(null);
        choiceField.setGravity(Gravity.CENTER_VERTICAL);
        choiceField.setTextColor(Color.BLACK);
        choiceField.setHintTextColor(Color.parseColor("#AAAAAA"));
        choiceField.setTextSize(14);

        optionRow.addView(badge);
        optionRow.addView(choiceField);

        // Selection listener for participants
        optionRow.setOnClickListener(v -> {
            if ("host".equals(userRole)) return;

            resetOptionBorders();
            highlightSelectedOption(optionRow, colorHex);
            currentSelectedVote = choiceField.getText().toString();
        });

        optionsContainer.addView(optionRow);
    }

    private void resetOptionBorders() {
        for (int i = 0; i < optionsContainer.getChildCount(); i++) {
            View child = optionsContainer.getChildAt(i);
            String originalColorHex = coloredBorder[i % coloredBorder.length];
            child.setBackground(getDynamicBorder(originalColorHex));
        }
    }

    private void highlightSelectedOption(View row, String colorHex) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setCornerRadius(dpToPx(12));
        drawable.setColor(Color.parseColor("#1F" + colorHex.substring(1)));
        drawable.setStroke(dpToPx(3), Color.parseColor(colorHex));
        row.setBackground(drawable);
    }

    private GradientDrawable getDynamicBorder(String colorHex) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setCornerRadius(dpToPx(12));
        drawable.setColor(Color.WHITE);
        drawable.setStroke(dpToPx(1), Color.parseColor(colorHex));
        return drawable;
    }

    private int dpToPx(int dp) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round((float) dp * density);
    }

    private void disableInteractionMatrix() {
        for (int i = 0; i < optionsContainer.getChildCount(); i++) {
            View child = optionsContainer.getChildAt(i);
            child.setClickable(false);
            child.setEnabled(false);
        }
        if (btnPublish != null) btnPublish.setEnabled(false);
    }

    private void listenForIncomingVotes() {
        if (roomCode == null) return;

        firebaseCon.startListeningForResponses(roomCode, new FirebaseCon.response_listener_callback() {
            @Override
            public void onResponseReceived(com.google.firebase.database.DataSnapshot responseSnapshot) {
                // Realtime vote updates can be logged or reflected here
            }

            @Override
            public void onError(String message) {
                Toast.makeText(polls_creation_activity.this, "Live sync error: " + message, Toast.LENGTH_SHORT).show();
            }
        });
    }
}