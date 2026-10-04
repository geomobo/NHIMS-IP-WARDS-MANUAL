package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.os.CountDownTimer;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.widget.RelativeLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import java.util.ArrayList;
import java.util.List;

public class quiz_creation_activity extends AppCompatActivity {

    FirebaseCon firebaseCon;
    private session_manager session;

    private ProgressBar progressBar;
    private FrameLayout frame;

    private TextView counterView;
    private TextView questionsAddedText;

    private Button add_button, publish_button;

    private EditText question_input, txtChoice1, txtChoice2, txtChoice3, txtChoice4;

    private RelativeLayout c1, c2, c3, c4;
    private ImageView imgChoice1, imgChoice2, imgChoice3, imgChoice4;

    private int indexOfAnser = -1;

    private String roomCode;
    private String userRole;

    // ---------- HOST-only state ----------
    private final int[] timeOptions = {15, 30, 45, 60};
    private int timeOptionIndex = 1; // defaults to 30s
    private int selectedTimeLimit = timeOptions[timeOptionIndex];
    private List<QuestionModel> quizQuestionList = new ArrayList<>();

    // ---------- PARTICIPANT-only state ----------
    private List<QuestionModel> participantQuiz = new ArrayList<>();
    private int currentQuestionIndex = 0;
    private int participantTimeLimit = 30;
    private CountDownTimer participantTimer;
    private int participantSelectedIndex = -1;
    private final RelativeLayout[] choiceRows = new RelativeLayout[4];
    private final ImageView[] choiceIcons = new ImageView[4];
    private final EditText[] choiceFields = new EditText[4];

    @Override
    protected void onCreate(Bundle saveInstanceState) {
        super.onCreate(saveInstanceState);
        setContentView(R.layout.quiz_creation_activity);

        getWindow().getDecorView().post(() -> {
            ActionBarUtils.hide(quiz_creation_activity.this);
        });

        firebaseCon = new FirebaseCon();
        session = new session_manager(this);

        roomCode = getIntent().getStringExtra("roomCode");
        userRole = getIntent().getStringExtra("role");
        if (userRole == null) userRole = "participants";

        counterView = findViewById(R.id.counterView);
        progressBar = findViewById(R.id.progressBar);
        frame = findViewById(R.id.frame);
        question_input = findViewById(R.id.question_input);
        questionsAddedText = findViewById(R.id.questionsAddedText);

        txtChoice1 = findViewById(R.id.txtChoice1);
        txtChoice2 = findViewById(R.id.txtChoice2);
        txtChoice3 = findViewById(R.id.txtChoice3);
        txtChoice4 = findViewById(R.id.txtChoice4);

        add_button = findViewById(R.id.add_button);
        publish_button = findViewById(R.id.publish_button);

        c1 = findViewById(R.id.choice1);
        c2 = findViewById(R.id.choice2);
        c3 = findViewById(R.id.choice3);
        c4 = findViewById(R.id.choice4);

        imgChoice1 = findViewById(R.id.imgChoice1);
        imgChoice2 = findViewById(R.id.imgChoice2);
        imgChoice3 = findViewById(R.id.imgChoice3);
        imgChoice4 = findViewById(R.id.imgChoice4);

        choiceRows[0] = c1; choiceRows[1] = c2; choiceRows[2] = c3; choiceRows[3] = c4;
        choiceIcons[0] = imgChoice1; choiceIcons[1] = imgChoice2; choiceIcons[2] = imgChoice3; choiceIcons[3] = imgChoice4;
        choiceFields[0] = txtChoice1; choiceFields[1] = txtChoice2; choiceFields[2] = txtChoice3; choiceFields[3] = txtChoice4;

        Nav_handler.nav(this, "history");

        applyUserPrivileges();
    }

    private void applyUserPrivileges() {
        if ("host".equals(userRole)) {
            setupHostView();
        } else {
            setupParticipantView();
        }
    }

    // HOST

    private void setupHostView() {
        add_button.setVisibility(View.VISIBLE);
        publish_button.setText("Publish Quiz");

        setChoiceFieldsEditable(true);

        setupChoiceRowClicks();
        setupActionButtons();
        setupTimeLimitPicker();
        updateQuestionsAddedCounter();
    }

    private void setupTimeLimitPicker() {
        updateTimeLimitDisplay();

        frame.setOnClickListener(v -> {
            timeOptionIndex = (timeOptionIndex + 1) % timeOptions.length;
            selectedTimeLimit = timeOptions[timeOptionIndex];
            updateTimeLimitDisplay();
        });
    }

    private void updateTimeLimitDisplay() {
        counterView.setText(selectedTimeLimit + "s");
        int maxTime = timeOptions[timeOptions.length - 1];
        int progressPercentage = (selectedTimeLimit * 100) / maxTime;
        if (progressBar != null) {
            progressBar.setProgress(progressPercentage);
        }
    }

    private void setupChoiceRowClicks() {
        c1.setOnClickListener(v -> updateCorrectAnswerSelection(0));
        c2.setOnClickListener(v -> updateCorrectAnswerSelection(1));
        c3.setOnClickListener(v -> updateCorrectAnswerSelection(2));
        c4.setOnClickListener(v -> updateCorrectAnswerSelection(3));
    }

    private void updateCorrectAnswerSelection(int selectedIndex) {
        indexOfAnser = selectedIndex;

        for (int i = 0; i < 4; i++) {
            choiceIcons[i].setImageResource(R.drawable.ic_circle_outline);
            choiceRows[i].setBackgroundResource(R.drawable.choice_default_bg);
        }

        choiceIcons[selectedIndex].setImageResource(R.drawable.ic_check_circle);
        choiceRows[selectedIndex].setBackgroundResource(R.drawable.choice_selected_bg);
    }

    private void setupActionButtons() {
        add_button.setOnClickListener(v -> {
            String questionText = question_input.getText().toString().trim();
            String optionA = txtChoice1.getText().toString().trim();
            String optionB = txtChoice2.getText().toString().trim();
            String optionC = txtChoice3.getText().toString().trim();
            String optionD = txtChoice4.getText().toString().trim();

            if (TextUtils.isEmpty(questionText) || TextUtils.isEmpty(optionA) ||
                    TextUtils.isEmpty(optionB) || TextUtils.isEmpty(optionC) || TextUtils.isEmpty(optionD)) {
                Toast.makeText(this, "Please write a question and fill out all 4 options!", Toast.LENGTH_SHORT).show();
                return;
            }
            if (indexOfAnser == -1) {
                Toast.makeText(this, "Please select which option is the correct answer!", Toast.LENGTH_SHORT).show();
                return;
            }

            List<String> dynamicChoices = new ArrayList<>();
            dynamicChoices.add(optionA);
            dynamicChoices.add(optionB);
            dynamicChoices.add(optionC);
            dynamicChoices.add(optionD);

            quizQuestionList.add(new QuestionModel(questionText, dynamicChoices, indexOfAnser));

            resetFormFields();
            updateQuestionsAddedCounter();
            Toast.makeText(this, "Question added!", Toast.LENGTH_SHORT).show();
        });

        publish_button.setOnClickListener(v -> {
            if (quizQuestionList.isEmpty()) {
                Toast.makeText(this, "Cannot publish an empty quiz! Add some questions first.", Toast.LENGTH_SHORT).show();
                return;
            }

            String activeRoomCode = getIntent().getStringExtra("roomCode");
            if (activeRoomCode == null || activeRoomCode.isEmpty()) {
                Toast.makeText(this, "Room Code missing!", Toast.LENGTH_SHORT).show();
                return;
            }

            firebaseCon.saveQuizTimeLimit(activeRoomCode, selectedTimeLimit);

            firebaseCon.saveQuiz(activeRoomCode, quizQuestionList, new FirebaseCon.room_creation_callback() {
                @Override
                public void onSuccess(String roomCode, String activityType) {
                    Toast.makeText(quiz_creation_activity.this, "Quiz safely synchronized and published!", Toast.LENGTH_LONG).show();

                    Intent intent = new Intent(quiz_creation_activity.this, room_confirmation.class);
                    intent.putExtra("roomCode", roomCode);
                    intent.putExtra("activityType", "quiz");
                    intent.putExtra("role", "host");
                    startActivity(intent);
                    finish();
                }

                @Override
                public void onFailure(String message) {
                    Toast.makeText(quiz_creation_activity.this, "Firebase Upload Error: " + message, Toast.LENGTH_LONG).show();
                }
            });
        });
    }

    private void updateQuestionsAddedCounter() {
        int count = quizQuestionList.size();
        questionsAddedText.setText(count + (count == 1 ? " question added" : " questions added"));
    }

    private void resetFormFields() {
        question_input.setText("");
        txtChoice1.setText("");
        txtChoice2.setText("");
        txtChoice3.setText("");
        txtChoice4.setText("");
        indexOfAnser = -1;
        for (int i = 0; i < 4; i++) {
            choiceIcons[i].setImageResource(R.drawable.ic_circle_outline);
            choiceRows[i].setBackgroundResource(R.drawable.choice_default_bg);
        }
    }

    // PARTICIPANT
    private void setupParticipantView() {
        add_button.setVisibility(View.GONE);
        setChoiceFieldsEditable(false);

        for (int i = 0; i < 4; i++) {
            final int index = i;
            choiceRows[i].setOnClickListener(v -> selectParticipantAnswer(index));
        }

        publish_button.setText("Submit Answer");
        publish_button.setEnabled(false);
        publish_button.setOnClickListener(v -> submitCurrentAnswerAndAdvance());

        if (roomCode == null) return;

        firebaseCon.getQuizTimeLimit(roomCode, seconds -> {
            participantTimeLimit = seconds;
            loadParticipantQuiz();
        });
    }

    private void loadParticipantQuiz() {
        firebaseCon.quizListener(roomCode, new FirebaseCon.quiz_callback() {
            @Override
            public void onQuizReceived(List<QuestionModel> quiz) {
                if (!participantQuiz.isEmpty()) return; // only load once, ignore live re-triggers mid-quiz
                participantQuiz = quiz;
                if (participantQuiz.isEmpty()) {
                    Toast.makeText(quiz_creation_activity.this, "Waiting for the host to publish the quiz...", Toast.LENGTH_LONG).show();
                    return;
                }
                currentQuestionIndex = 0;
                showQuestion(currentQuestionIndex);
            }

            @Override
            public void onError(String message) {
                Toast.makeText(quiz_creation_activity.this, "Error loading quiz: " + message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void showQuestion(int index) {
        QuestionModel q = participantQuiz.get(index);

        question_input.setText(q.getQuestionText());
        questionsAddedText.setText("Question " + (index + 1) + " of " + participantQuiz.size());

        List<String> choices = q.getChoices();
        for (int i = 0; i < 4; i++) {
            choiceFields[i].setText(i < choices.size() ? choices.get(i) : "");
            choiceIcons[i].setImageResource(R.drawable.ic_circle_outline);
            choiceRows[i].setBackgroundResource(R.drawable.choice_default_bg);
            choiceRows[i].setEnabled(true);
        }

        participantSelectedIndex = -1;
        publish_button.setEnabled(false);

        startParticipantTimer();
    }

    private void selectParticipantAnswer(int index) {
        participantSelectedIndex = index;
        for (int i = 0; i < 4; i++) {
            choiceIcons[i].setImageResource(R.drawable.ic_circle_outline);
            choiceRows[i].setBackgroundResource(R.drawable.choice_default_bg);
        }
        choiceIcons[index].setImageResource(R.drawable.ic_check_circle);
        choiceRows[index].setBackgroundResource(R.drawable.choice_selected_bg);
        publish_button.setEnabled(true);
    }

    private void startParticipantTimer() {
        if (participantTimer != null) participantTimer.cancel();

        long totalMillis = participantTimeLimit * 1000L;
        participantTimer = new CountDownTimer(totalMillis, 1000) {
            @Override
            public void onTick(long millisUntilFinished) {
                int secondsLeft = (int) (millisUntilFinished / 1000);
                counterView.setText(String.valueOf(secondsLeft));
                int progressPercentage = (int) ((millisUntilFinished * 100) / totalMillis);
                progressBar.setProgress(progressPercentage);
            }

            @Override
            public void onFinish() {
                counterView.setText("0");
                progressBar.setProgress(0);
                submitCurrentAnswerAndAdvance();
            }
        }.start();
    }

    private String getParticipantId() {
        String loggedId = session.getUserID();
        if (loggedId != null && !loggedId.isEmpty()) return loggedId;

        // Guest ID fallback
        String guestId = getSharedPreferences("AppPrefs", MODE_PRIVATE)
                .getString("PARTICIPANT_ID", null);
        if (guestId == null) {
            guestId = "user_" + java.util.UUID.randomUUID().toString().substring(0, 8);
            getSharedPreferences("AppPrefs", MODE_PRIVATE).edit()
                    .putString("PARTICIPANT_ID", guestId).apply();
        }
        return guestId;
    }

    private void submitCurrentAnswerAndAdvance() {
        if (participantTimer != null) participantTimer.cancel();

        QuestionModel q = participantQuiz.get(currentQuestionIndex);
        String userID = getParticipantId();

        if (roomCode != null) {
            String answerText = participantSelectedIndex != -1
                    ? q.getChoices().get(participantSelectedIndex)
                    : "";
            boolean isCorrect = participantSelectedIndex == q.getCorrectAnswerIndex();
            firebaseCon.quizResponse(roomCode, userID, currentQuestionIndex, answerText, isCorrect);
        }

        for (int i = 0; i < 4; i++) choiceRows[i].setEnabled(false);

        currentQuestionIndex++;
        if (currentQuestionIndex < participantQuiz.size()) {
            showQuestion(currentQuestionIndex);
        } else {
            questionsAddedText.setText("Quiz complete!");
            publish_button.setEnabled(false);
            Toast.makeText(this, "Quiz finished — answers submitted!", Toast.LENGTH_LONG).show();
        }
    }

    private void setChoiceFieldsEditable(boolean editable) {
        for (EditText field : choiceFields) {
            field.setFocusable(editable);
            field.setFocusableInTouchMode(editable);
            field.setCursorVisible(editable);
        }
        question_input.setFocusable(editable);
        question_input.setFocusableInTouchMode(editable);
        question_input.setCursorVisible(editable);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (participantTimer != null) participantTimer.cancel();
    }
}