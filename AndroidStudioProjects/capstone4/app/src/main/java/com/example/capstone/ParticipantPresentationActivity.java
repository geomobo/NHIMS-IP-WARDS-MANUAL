package com.example.capstone;

import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class ParticipantPresentationActivity extends AppCompatActivity {

    private TextView tvParticipantRoomCode;
    private TextView tvParticipantSlideTitle;
    private TextView tvParticipantSlideContent;
    private TextView tvParticipantSlideNumberBg;
    private LinearLayout participantProgressTrack;

    private LinearLayout interactiveCardContainer;
    private TextView tvModuleTypeBadge;
    private TextView tvModuleQuestion;
    private LinearLayout dynamicOptionsContainer;
    private Button btnSubmitResponse;
    private TextView tvSubmittedStatus;

    private DatabaseReference roomRef;
    private ValueEventListener roomStateListener;
    private session_manager sm;

    private String roomCode;
    private String participantId;

    private int currentSlideIndex = 0;
    private String activeModuleType = null;
    private RadioGroup optionsRadioGroup;
    private EditText etOpenAnswer;

    private int currentQuizCorrectIndex = -1;
    private String currentQuizCorrectAnswerStr = null;
    private final List<String> currentOptionTexts = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_participant_presentation);

        roomCode = getIntent().getStringExtra("ROOM_CODE");
        if (roomCode == null || roomCode.trim().isEmpty()) {
            roomCode = "OPKOqK";
        }

        sm = new session_manager(this);
        String loggedUserId = sm.getUserID();

        if (loggedUserId != null && !loggedUserId.isEmpty()) {
            participantId = loggedUserId;
        } else {
            participantId = getSharedPreferences("AppPrefs", MODE_PRIVATE)
                    .getString("PARTICIPANT_ID", null);
            if (participantId == null) {
                participantId = "user_" + UUID.randomUUID().toString().substring(0, 8);
                getSharedPreferences("AppPrefs", MODE_PRIVATE)
                        .edit()
                        .putString("PARTICIPANT_ID", participantId)
                        .apply();
            }
        }

        initViews();
        Nav_handler.nav(this, "history");
        listenToRoomUpdates();
        registerParticipantPresence();
    }

    private void registerParticipantPresence() {
        if (roomRef == null || participantId == null) return;

        DatabaseReference pRef = roomRef.child("participants").child(participantId);

        String name = sm != null ? sm.getUsername() : null;
        if (name == null || name.trim().isEmpty()) {
            name = "Participant " + (participantId.length() > 6 ? participantId.substring(0, 6) : participantId);
        }

        Map<String, Object> pMap = new HashMap<>();
        pMap.put("userID", participantId);
        pMap.put("name", name);
        pMap.put("status", "online");
        pMap.put("joinedAt", System.currentTimeMillis());

        pRef.setValue(pMap);
        pRef.child("status").onDisconnect().setValue("offline");
    }

    private void initViews() {
        tvParticipantRoomCode = findViewById(R.id.tvParticipantRoomCode);
        tvParticipantSlideTitle = findViewById(R.id.tvParticipantSlideTitle);
        tvParticipantSlideContent = findViewById(R.id.tvParticipantSlideContent);
        tvParticipantSlideNumberBg = findViewById(R.id.tvParticipantSlideNumBg);
        participantProgressTrack = findViewById(R.id.participantProgressTrack);

        interactiveCardContainer = findViewById(R.id.interactiveCardContainer);
        tvModuleTypeBadge = findViewById(R.id.tvModuleTypeBadge);
        tvModuleQuestion = findViewById(R.id.tvModuleQuestion);
        dynamicOptionsContainer = findViewById(R.id.dynamicOptionsContainer);
        btnSubmitResponse = findViewById(R.id.btnSubmitResponse);
        tvSubmittedStatus = findViewById(R.id.tvSubmittedStatus);

        tvParticipantRoomCode.setText("ROOM: " + roomCode.toUpperCase());
    }

    private void setupParticipantProgressTrack(int totalSlides) {
        if (participantProgressTrack == null || totalSlides <= 0) return;
        participantProgressTrack.removeAllViews();
        int marginPx = (int) (4 * getResources().getDisplayMetrics().density);

        for (int i = 0; i < totalSlides; i++) {
            View segment = new View(this);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, (int) (4 * getResources().getDisplayMetrics().density), 1.0f);
            if (i < totalSlides - 1) lp.setMarginEnd(marginPx);
            segment.setLayoutParams(lp);
            segment.setBackgroundResource(i <= currentSlideIndex ? R.drawable.bg_progress_fill : R.drawable.bg_progress_track);
            participantProgressTrack.addView(segment);
        }
    }

    private void listenToRoomUpdates() {
        roomRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app")
                .getReference("rooms")
                .child(roomCode);

        roomStateListener = new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (!snapshot.exists()) return;

                String status = snapshot.child("Status").getValue(String.class);
                if ("inactive".equalsIgnoreCase(status)) {
                    Toast.makeText(ParticipantPresentationActivity.this, "The host has ended this session.", Toast.LENGTH_LONG).show();
                    
                    session_manager sm = new session_manager(ParticipantPresentationActivity.this);
                    sm.createSession(null);

                    finish();
                    return;
                }

                Object rawIndex = snapshot.child("currentSlideIndex").getValue();
                int newIndex = 0;
                if (rawIndex instanceof Number) {
                    newIndex = ((Number) rawIndex).intValue();
                }
                
                if (newIndex != currentSlideIndex || tvParticipantSlideTitle.getText().toString().isEmpty()) {
                    currentSlideIndex = newIndex;
                }

                DataSnapshot slidesSnap = snapshot.child("slides");
                if (!slidesSnap.exists()) {
                     return;
                }

                long totalSlidesCount = slidesSnap.getChildrenCount();
                setupParticipantProgressTrack((int) totalSlidesCount);

                DataSnapshot slideSnap = slidesSnap.child(String.valueOf(currentSlideIndex));
                if (slideSnap.exists()) {
                    SlideModel slide = slideSnap.getValue(SlideModel.class);
                    if (slide != null) {
                        tvParticipantSlideTitle.setText(slide.getTitle() != null ? slide.getTitle() : "");
                        tvParticipantSlideContent.setText(slide.getContent() != null ? slide.getContent() : "");
                        
                        String formattedIndex = String.format("%02d", currentSlideIndex + 1);
                        tvParticipantSlideNumberBg.setText(formattedIndex);
                        tvParticipantSlideNumberBg.setVisibility(View.VISIBLE);

                        String finalModuleType = null;
                        DataSnapshot activeModuleSnap = snapshot.child("activeModule");
                        if (activeModuleSnap.exists()) {
                            finalModuleType = activeModuleSnap.child("type").getValue(String.class);
                        }
                        
                        if (finalModuleType == null) {
                            if (slide.hasPoll()) finalModuleType = "poll";
                            else if (slide.hasQuiz()) finalModuleType = "quiz";
                            else if (slide.hasOpenQuestion()) finalModuleType = "open_question";
                        }

                        if (finalModuleType != null) {
                            renderActiveModule(slideSnap, finalModuleType);
                        } else {
                            interactiveCardContainer.setVisibility(View.GONE);
                            tvParticipantSlideTitle.setVisibility(View.VISIBLE);
                            tvParticipantSlideContent.setVisibility(View.VISIBLE);
                        }
                    }
                } else {
                    interactiveCardContainer.setVisibility(View.GONE);
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {}
        };

        roomRef.addValueEventListener(roomStateListener);
    }

    private void renderActiveModule(DataSnapshot slideSnap, String moduleType) {
        if (moduleType == null || !slideSnap.exists()) {
            interactiveCardContainer.setVisibility(View.GONE);
            return;
        }

        activeModuleType = moduleType;
        DataSnapshot moduleData = null;

        if (slideSnap.child("ai_modules").hasChild(moduleType)) {
            moduleData = slideSnap.child("ai_modules").child(moduleType);
        } else if (slideSnap.child("manual_modules").hasChild(moduleType)) {
            moduleData = slideSnap.child("manual_modules").child(moduleType);
        } else if (slideSnap.child("modules").hasChild(moduleType)) {
            moduleData = slideSnap.child("modules").child(moduleType);
        }

        if (moduleData == null) {
            interactiveCardContainer.setVisibility(View.GONE);
            return;
        }

        interactiveCardContainer.setVisibility(View.VISIBLE);
        dynamicOptionsContainer.removeAllViews();
        tvSubmittedStatus.setVisibility(View.GONE);
        btnSubmitResponse.setVisibility(View.VISIBLE);

        tvParticipantSlideTitle.setVisibility(View.VISIBLE);
        tvParticipantSlideContent.setVisibility(View.VISIBLE);

        String question = moduleData.child("question").getValue(String.class);
        if (question == null) {
            question = moduleData.getValue(String.class);
        }
        tvModuleQuestion.setText(question != null ? question : "");

        currentQuizCorrectIndex = -1;
        currentQuizCorrectAnswerStr = null;
        currentOptionTexts.clear();

        if ("quiz".equals(moduleType)) {
            DataSnapshot correctIndexSnap = moduleData.child("correctAnswerIndex");
            if (correctIndexSnap.exists()) {
                Object val = correctIndexSnap.getValue();
                if (val instanceof Number) {
                    currentQuizCorrectIndex = ((Number) val).intValue();
                } else if (val instanceof String) {
                    try {
                        currentQuizCorrectIndex = Integer.parseInt((String) val);
                    } catch (NumberFormatException ignored) {}
                }
            }

            DataSnapshot correctStrSnap = moduleData.child("correctAnswer");
            if (correctStrSnap.exists()) {
                Object val = correctStrSnap.getValue();
                if (val instanceof String) {
                    currentQuizCorrectAnswerStr = (String) val;
                } else if (val instanceof Number) {
                    currentQuizCorrectIndex = ((Number) val).intValue();
                }
            }

            // Fallback for legacy slides created before correctAnswerIndex was added
            if (currentQuizCorrectIndex == -1 && currentQuizCorrectAnswerStr == null) {
                currentQuizCorrectIndex = 0;
            }
        }

        if ("poll".equals(moduleType) || "quiz".equals(moduleType)) {
            boolean isQuiz = "quiz".equals(moduleType);
            tvModuleTypeBadge.setText(isQuiz ? "⚡ BIBLE QUIZ — 1 POINT" : "📊 PUBLIC POLL");
            tvModuleTypeBadge.setBackgroundColor(isQuiz ? 0xFFD97706 : 0xFF1B602A);

            optionsRadioGroup = new RadioGroup(this);
            optionsRadioGroup.setOrientation(RadioGroup.VERTICAL);

            DataSnapshot optionsSnap = moduleData.child("options");
            if (!optionsSnap.exists()) {
                optionsSnap = moduleData.child("choices");
            }

            char choiceLetter = 'A';
            int index = 0;
            for (DataSnapshot opt : optionsSnap.getChildren()) {
                String optionText = opt.getValue(String.class);
                if (optionText != null) {
                    currentOptionTexts.add(optionText);
                    RadioButton rb = new RadioButton(this);
                    rb.setId(View.generateViewId());
                    rb.setTag(index);
                    
                    String displayText = isQuiz ? (choiceLetter + ". " + optionText) : optionText;
                    rb.setText(displayText);
                    rb.setTextColor(0xFFFFFFFF);
                    rb.setTextSize(15);
                    rb.setPadding(20, 16, 20, 16);

                    optionsRadioGroup.addView(rb);
                    index++;
                    choiceLetter++;
                }
            }
            dynamicOptionsContainer.addView(optionsRadioGroup);

        } else if ("open_question".equals(moduleType)) {
            tvModuleTypeBadge.setText("Q&A DISCUSSION");
            tvModuleTypeBadge.setBackgroundColor(0xFF2563EB);

            etOpenAnswer = new EditText(this);
            etOpenAnswer.setHint("Type your answer here...");
            etOpenAnswer.setHintTextColor(0xFF8A8299);
            etOpenAnswer.setTextColor(0xFFFFFFFF);
            etOpenAnswer.setBackgroundResource(R.drawable.bg_interactive_option);
            etOpenAnswer.setPadding(40, 40, 40, 40);
            etOpenAnswer.setGravity(android.view.Gravity.TOP);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dpToPx(120));
            etOpenAnswer.setLayoutParams(lp);
            dynamicOptionsContainer.addView(etOpenAnswer);
        }

        checkExistingResponse();
        btnSubmitResponse.setOnClickListener(v -> submitResponse());
    }

    private void checkExistingResponse() {
        roomRef.child("responses").child(String.valueOf(currentSlideIndex)).child(participantId)
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            btnSubmitResponse.setVisibility(View.GONE);
                            tvSubmittedStatus.setVisibility(View.VISIBLE);

                            if (optionsRadioGroup != null) {
                                for (int i = 0; i < optionsRadioGroup.getChildCount(); i++) {
                                    optionsRadioGroup.getChildAt(i).setEnabled(false);
                                }
                            }

                            if ("quiz".equals(activeModuleType)) {
                                Boolean isCorrect = snapshot.child("isCorrect").getValue(Boolean.class);
                                String userAns = snapshot.child("answer").getValue(String.class);

                                if (isCorrect != null && isCorrect) {
                                    tvSubmittedStatus.setText("🎉 CORRECT ANSWER! (+1 Point)\nYour Choice: " + (userAns != null ? userAns : ""));
                                    tvSubmittedStatus.setBackgroundColor(0xFF166534); // Dark Green
                                    tvSubmittedStatus.setTextColor(0xFF4ADE80); // Bright Green
                                    tvSubmittedStatus.setPadding(24, 20, 24, 20);
                                } else {
                                    String correctText = "";
                                    if (currentQuizCorrectIndex >= 0 && currentQuizCorrectIndex < currentOptionTexts.size()) {
                                        char letter = (char) ('A' + currentQuizCorrectIndex);
                                        correctText = letter + ". " + currentOptionTexts.get(currentQuizCorrectIndex);
                                    } else if (currentQuizCorrectAnswerStr != null) {
                                        correctText = currentQuizCorrectAnswerStr;
                                    }

                                    tvSubmittedStatus.setText("❌ INCORRECT ANSWER\nYour Choice: " + (userAns != null ? userAns : "") +
                                            (correctText.isEmpty() ? "" : "\nCorrect Answer: " + correctText));
                                    tvSubmittedStatus.setBackgroundColor(0xFF7F1D1D); // Dark Red
                                    tvSubmittedStatus.setTextColor(0xFFFCA5A5); // Light Red
                                    tvSubmittedStatus.setPadding(24, 20, 24, 20);
                                }
                            } else {
                                String userAns = snapshot.child("answer").getValue(String.class);
                                tvSubmittedStatus.setText("Response Submitted: " + (userAns != null ? userAns : ""));
                                tvSubmittedStatus.setTextColor(0xFF10B981);
                            }

                            calculateTotalQuizScore();
                        }
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {}
                });
    }

    private void calculateTotalQuizScore() {
        roomRef.child("responses").addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                int totalQuizQuestions = 0;
                int totalCorrect = 0;

                for (DataSnapshot slideNode : snapshot.getChildren()) {
                    if (slideNode.hasChild(participantId)) {
                        DataSnapshot pResp = slideNode.child(participantId);
                        String type = pResp.child("type").getValue(String.class);
                        if ("quiz".equals(type)) {
                            totalQuizQuestions++;
                            Boolean isCorrect = pResp.child("isCorrect").getValue(Boolean.class);
                            if (isCorrect != null && isCorrect) {
                                totalCorrect++;
                            }
                        }
                    }
                }

                if (totalQuizQuestions > 0) {
                    tvParticipantRoomCode.setText("ROOM: " + roomCode.toUpperCase() + "  |  🏆 SCORE: " + totalCorrect + "/" + totalQuizQuestions);
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {}
        });
    }

    private void submitResponse() {
        String answerValue = "";
        int selectedIndex = -1;

        if ("poll".equals(activeModuleType) || "quiz".equals(activeModuleType)) {
            if (optionsRadioGroup == null) return;
            int selectedId = optionsRadioGroup.getCheckedRadioButtonId();
            if (selectedId == -1) {
                Toast.makeText(this, "Please select an option", Toast.LENGTH_SHORT).show();
                return;
            }
            RadioButton selectedRb = findViewById(selectedId);
            answerValue = selectedRb.getText().toString();
            if (selectedRb.getTag() instanceof Integer) {
                selectedIndex = (Integer) selectedRb.getTag();
            }
        } else if ("open_question".equals(activeModuleType)) {
            if (etOpenAnswer == null) return;
            answerValue = etOpenAnswer.getText().toString().trim();
            if (answerValue.isEmpty()) {
                Toast.makeText(this, "Please write an answer", Toast.LENGTH_SHORT).show();
                return;
            }
        }

        Map<String, Object> responseData = new HashMap<>();
        responseData.put("type", activeModuleType);
        responseData.put("answer", answerValue);
        responseData.put("selectedIndex", selectedIndex);
        responseData.put("timestamp", System.currentTimeMillis());

        if ("quiz".equals(activeModuleType)) {
            boolean isCorrect = false;
            if (currentQuizCorrectIndex >= 0) {
                isCorrect = (selectedIndex == currentQuizCorrectIndex);
            } else if (currentQuizCorrectAnswerStr != null) {
                isCorrect = answerValue.equalsIgnoreCase(currentQuizCorrectAnswerStr)
                        || (selectedIndex >= 0 && selectedIndex < currentOptionTexts.size()
                        && currentOptionTexts.get(selectedIndex).equalsIgnoreCase(currentQuizCorrectAnswerStr));
            }
            responseData.put("isCorrect", isCorrect);
        }

        roomRef.child("responses").child(String.valueOf(currentSlideIndex)).child(participantId).setValue(responseData)
                .addOnSuccessListener(aVoid -> {
                    Toast.makeText(this, "Response submitted!", Toast.LENGTH_SHORT).show();
                    checkExistingResponse();
                });
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (roomRef != null && roomStateListener != null) {
            roomRef.removeEventListener(roomStateListener);
        }
    }

    private int dpToPx(float dp) {
        return (int) (dp * getResources().getDisplayMetrics().density + 0.5f);
    }
}