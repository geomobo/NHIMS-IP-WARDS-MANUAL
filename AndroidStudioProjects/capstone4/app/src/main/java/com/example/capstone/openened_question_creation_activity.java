package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

public class openened_question_creation_activity extends AppCompatActivity {

    private FirebaseCon firebaseCon;
    private session_manager session;

    private EditText questionare_field;
    private TextView questionsAddedText;
    private LinearLayout hostReviewContainer;
    private LinearLayout questionsContainer;
    private Button button2, button3; // add / publish-or-submit

    private String roomCode;
    private String userRole;

    // Host: in-memory list of questions being composed before publish
    private final List<String> hostQuestionList = new ArrayList<>();

    // Participant: one EditText per question, in the same order as questionsContainer's children
    private final List<EditText> participantAnswerFields = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.openened_question_creation_activity);

        getWindow().getDecorView().post(() -> ActionBarUtils.hide(this));

        firebaseCon = new FirebaseCon();
        session = new session_manager(this);

        roomCode = getIntent().getStringExtra("roomCode");
        userRole = getIntent().getStringExtra("role");
        if (userRole == null) userRole = "participants";

        ImageButton backButton = findViewById(R.id.backButton);
        questionare_field = findViewById(R.id.questionare_field);
        questionsAddedText = findViewById(R.id.questionsAddedText);
        hostReviewContainer = findViewById(R.id.hostReviewContainer);
        questionsContainer = findViewById(R.id.questionsContainer);
        button2 = findViewById(R.id.button2);
        button3 = findViewById(R.id.button3);

        Nav_handler.nav(this, "history");

        backButton.setOnClickListener(v -> getOnBackPressedDispatcher().onBackPressed());

        applyUserPrivileges();
    }

    private void applyUserPrivileges() {
        if ("host".equals(userRole)) {
            questionare_field.setVisibility(View.VISIBLE);
            questionsAddedText.setVisibility(View.VISIBLE);
            hostReviewContainer.setVisibility(View.VISIBLE);
            questionsContainer.setVisibility(View.GONE);

            button2.setVisibility(View.VISIBLE);
            button2.setOnClickListener(v -> handleAddQuestion());

            button3.setText(getString(R.string.publish_question));
            button3.setOnClickListener(v -> handlePublishQuestions());

        } else {
            questionare_field.setVisibility(View.GONE);
            questionsAddedText.setVisibility(View.GONE);
            hostReviewContainer.setVisibility(View.GONE);
            questionsContainer.setVisibility(View.VISIBLE);

            button2.setVisibility(View.GONE);

            button3.setText(getString(R.string.submit_answers));
            button3.setOnClickListener(v -> handleSubmitAnswers());

            loadLiveQuestions();
        }
    }

    // ---------- HOST ----------

    private void handleAddQuestion() {
        String questionText = questionare_field.getText().toString().trim();

        if (questionText.isEmpty()) {
            Toast.makeText(this, "Please write a question first!", Toast.LENGTH_SHORT).show();
            return;
        }

        hostQuestionList.add(questionText);
        questionare_field.setText("");
        renderHostReviewList();
        Toast.makeText(this, "Question added!", Toast.LENGTH_SHORT).show();
    }

    private void renderHostReviewList() {
        hostReviewContainer.removeAllViews();

        for (int i = 0; i < hostQuestionList.size(); i++) {
            final int index = i;

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            row.setPadding(dpToPx(14), dpToPx(12), dpToPx(14), dpToPx(12));
            row.setBackgroundResource(R.drawable.choice_default_bg);

            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            rowParams.setMargins(0, 0, 0, dpToPx(10));
            row.setLayoutParams(rowParams);

            TextView questionLabel = new TextView(this);
            questionLabel.setText(getString(R.string.numbered_question, index + 1, hostQuestionList.get(index)));
            questionLabel.setTextColor(ContextCompat.getColor(this, R.color.black));
            questionLabel.setTextSize(14);
            LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                    0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            questionLabel.setLayoutParams(labelParams);
            row.addView(questionLabel);

            TextView deleteButton = new TextView(this);
            deleteButton.setText("✕");
            deleteButton.setTextColor(android.graphics.Color.parseColor("#ea455d"));
            deleteButton.setTextSize(16);
            deleteButton.setPadding(dpToPx(12), 0, 0, 0);
            deleteButton.setOnClickListener(v -> {
                hostQuestionList.remove(index);
                renderHostReviewList();
            });
            row.addView(deleteButton);

            hostReviewContainer.addView(row);
        }

        updateQuestionsAddedCounter();
    }

    private void updateQuestionsAddedCounter() {
        int count = hostQuestionList.size();
        questionsAddedText.setText(getString(R.string.questions_added_count, count));
    }

    private void handlePublishQuestions() {
        if (hostQuestionList.isEmpty()) {
            Toast.makeText(this, "Add at least one question before publishing!", Toast.LENGTH_SHORT).show();
            return;
        }
        if (roomCode == null) return;

        firebaseCon.saveOpenQuestions(roomCode, hostQuestionList, new FirebaseCon.room_creation_callback() {
            @Override
            public void onSuccess(String publishedRoomCode, String activityType) {
                Toast.makeText(openened_question_creation_activity.this,
                        "Questions published successfully!", Toast.LENGTH_SHORT).show();

                button2.setEnabled(false);
                button3.setEnabled(false);
                disableReviewListEditing();

                // Navigate directly to the Room Confirmation activity
                Intent intent = new Intent(openened_question_creation_activity.this, room_confirmation.class);
                intent.putExtra("roomCode", publishedRoomCode);
                intent.putExtra("activityType", "question");
                intent.putExtra("role", "host");
                startActivity(intent);
                finish();
            }

            @Override
            public void onFailure(String message) {
                Toast.makeText(openened_question_creation_activity.this,
                        "Failed to publish: " + message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void disableReviewListEditing() {
        for (int i = 0; i < hostReviewContainer.getChildCount(); i++) {
            View row = hostReviewContainer.getChildAt(i);
            if (row instanceof LinearLayout) {
                LinearLayout rowLayout = (LinearLayout) row;
                for (int j = 0; j < rowLayout.getChildCount(); j++) {
                    rowLayout.getChildAt(j).setEnabled(false);
                }
            }
        }
    }

    // ---------- PARTICIPANT ----------

    private void loadLiveQuestions() {
        if (roomCode == null) return;

        firebaseCon.listenForOpenQuestions(roomCode, new FirebaseCon.polls_choices_callback() {
            @Override
            public void onChoicesReceived(List<String> questions) {
                renderQuestionCards(questions);
            }

            @Override
            public void onError(String message) {
                Toast.makeText(openened_question_creation_activity.this,
                        "Error loading questions: " + message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void renderQuestionCards(List<String> questions) {
        questionsContainer.removeAllViews();
        participantAnswerFields.clear();

        for (int i = 0; i < questions.size(); i++) {
            String questionText = questions.get(i);

            TextView questionLabel = new TextView(this);
            questionLabel.setText(getString(R.string.numbered_question, i + 1, questionText));
            questionLabel.setTextColor(ContextCompat.getColor(this, R.color.black));
            questionLabel.setTextSize(16);
            questionLabel.setPadding(0, dpToPx(16), 0, dpToPx(8));
            try {
                questionLabel.setTypeface(androidx.core.content.res.ResourcesCompat.getFont(this, R.font.tilt_warp));
            } catch (Exception ignored) {}
            questionsContainer.addView(questionLabel);

            EditText answerInput = new EditText(this);
            answerInput.setHint(getString(R.string.input_answer));
            answerInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE);
            answerInput.setMinLines(3);
            answerInput.setBackgroundResource(R.drawable.input_border);
            answerInput.setPadding(dpToPx(14), dpToPx(14), dpToPx(14), dpToPx(14));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            params.setMargins(0, 0, 0, dpToPx(20));
            answerInput.setTextColor(ContextCompat.getColor(this, R.color.black));
            answerInput.setElevation(10);
            answerInput.setLayoutParams(params);
            questionsContainer.addView(answerInput);

            participantAnswerFields.add(answerInput);
        }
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

    private void handleSubmitAnswers() {
        if (participantAnswerFields.isEmpty()) {
            Toast.makeText(this, "No questions to answer yet!", Toast.LENGTH_SHORT).show();
            return;
        }

        List<String> answers = new ArrayList<>();
        for (EditText field : participantAnswerFields) {
            String answer = field.getText().toString().trim();
            if (answer.isEmpty()) {
                Toast.makeText(this, "Please answer every question before submitting!", Toast.LENGTH_SHORT).show();
                return;
            }
            answers.add(answer);
        }

        String userID = getParticipantId();
        if (roomCode != null) {
            firebaseCon.submitOpenAnswers(roomCode, userID, answers);
            Toast.makeText(this, "Answers submitted successfully!", Toast.LENGTH_SHORT).show();
            disableAllAnswerFields();
        }
    }

    private void disableAllAnswerFields() {
        for (EditText field : participantAnswerFields) {
            field.setEnabled(false);
        }
        button3.setEnabled(false);
    }

    private int dpToPx(int dp) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round((float) dp * density);
    }
}