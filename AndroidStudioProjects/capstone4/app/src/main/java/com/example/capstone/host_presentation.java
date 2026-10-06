package com.example.capstone;

import android.os.Bundle;
import android.os.CountDownTimer;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.recyclerview.widget.ItemTouchHelper;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.google.android.material.bottomsheet.BottomSheetDialog;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class host_presentation extends AppCompatActivity {

    private LinearLayout progressTrack;

    private TextView tvRoomCode;
    private TextView tvSlideEyebrow;
    private TextView tvSlideTitle;
    private TextView tvSlideContent;
    private TextView tvSlideTracker;

    private Button btnTriggerPoll;
    private Button btnTriggerQuiz;
    private Button btnTriggerOpenQuestion;

    private ImageButton btnPrev;
    private ImageButton btnNext;
    private ImageButton btnSlideMenu;

    private LinearLayout moduleContainer;

    private DatabaseReference roomRef;
    private FirebaseCon firebaseCon;

    private String roomCode;

    private final List<SlideModel> slideList = new ArrayList<>();

    private int currentSlideIndex = 0;

    private ModuleModel currentPoll = null;
    private ModuleModel currentQuiz = null;
    private ModuleModel currentOpenQuestion = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.host_presentation_activity);

        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }

        roomCode = getIntent().getStringExtra("ROOM_CODE");

        if (roomCode == null || roomCode.trim().isEmpty()) {
            roomCode = "OPKOqK";
        }

        firebaseCon = new FirebaseCon();

        initViews();
        setupFirebase();
    }

    private void initViews() {
        progressTrack = findViewById(R.id.progressTrack);
        moduleContainer = findViewById(R.id.moduleContainer);

        tvRoomCode = findViewById(R.id.tvRoomCode);
        tvSlideEyebrow = findViewById(R.id.tvSlideEyebrow);
        tvSlideTitle = findViewById(R.id.tvSlideTitle);
        tvSlideContent = findViewById(R.id.tvSlideContent);
        tvSlideTracker = findViewById(R.id.tvSlideTracker);

        getWindow().getDecorView().post(() -> {
            ActionBarUtils.hide(this);
        });

        int pollId = getResources().getIdentifier("btnTriggerPoll", "id", getPackageName());
        if (pollId != 0) btnTriggerPoll = findViewById(pollId);

        int quizId = getResources().getIdentifier("btnTriggerQuiz", "id", getPackageName());
        if (quizId != 0) btnTriggerQuiz = findViewById(quizId);

        int openQuestionId = getResources().getIdentifier("btnTriggerOpenQuestion", "id", getPackageName());
        if (openQuestionId != 0) btnTriggerOpenQuestion = findViewById(openQuestionId);

        btnPrev = findViewById(R.id.btnPrev);
        btnNext = findViewById(R.id.btnNext);
        btnSlideMenu = findViewById(R.id.btnSlideMenu);

        tvRoomCode.setText("ROOM " + roomCode.toUpperCase());
        tvRoomCode.setOnClickListener(v -> showParticipantsDialog());

        btnPrev.setOnClickListener(v -> navigateSlide(-1));
        btnNext.setOnClickListener(v -> navigateSlide(1));
        btnSlideMenu.setOnClickListener(v -> showSlideMenu());

        if (btnTriggerPoll != null) {
            btnTriggerPoll.setOnClickListener(v -> {
                if (currentPoll != null) {
                    firebaseCon.triggerAiModule(roomCode, "poll");
                    Toast.makeText(this, "Poll broadcasted to participants!", Toast.LENGTH_SHORT).show();
                } else {
                    launchPollDialog();
                }
            });
        }

        if (btnTriggerQuiz != null) {
            btnTriggerQuiz.setOnClickListener(v -> {
                if (currentQuiz != null) {
                    firebaseCon.triggerAiModule(roomCode, "quiz");
                    Toast.makeText(this, "Quiz broadcasted to participants!", Toast.LENGTH_SHORT).show();
                } else {
                    launchQuizDialog();
                }
            });
        }

        if (btnTriggerOpenQuestion != null) {
            btnTriggerOpenQuestion.setOnClickListener(v -> {
                if (currentOpenQuestion != null) {
                    firebaseCon.triggerAiModule(roomCode, "open_question");
                    Toast.makeText(this, "Open Question broadcasted!", Toast.LENGTH_SHORT).show();
                } else {
                    launchOpenQuestionDialog();
                }
            });
        }
    }

    private void setupFirebase() {
        roomRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app")
                .getReference("rooms")
                .child(roomCode);

        roomRef.child("slides").addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                slideList.clear();
                for (DataSnapshot slideSnap : snapshot.getChildren()) {
                    SlideModel slide = slideSnap.getValue(SlideModel.class);
                    if (slide != null) {
                        slideList.add(slide);
                    }
                }

                if (!slideList.isEmpty()) {
                    setupProgressTrack(slideList.size());
                    updateSlideUI();
                } else {
                    loadFallbackMockData();
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Toast.makeText(host_presentation.this, "Failed to load slides: " + error.getMessage(), Toast.LENGTH_SHORT).show();
                loadFallbackMockData();
            }
        });

        listenForParticipants();
    }

    private final List<Map<String, Object>> joinedParticipants = new ArrayList<>();

    private void listenForParticipants() {
        if (roomRef == null) return;
        roomRef.child("participants").addValueEventListener(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                joinedParticipants.clear();
                int onlineCount = 0;

                for (DataSnapshot pSnap : snapshot.getChildren()) {
                    String pId = pSnap.getKey();
                    String name = pSnap.child("name").getValue(String.class);
                    String status = pSnap.child("status").getValue(String.class);

                    Map<String, Object> item = new HashMap<>();
                    item.put("id", pId);
                    item.put("name", name != null ? name : "Participant");
                    item.put("status", status != null ? status : "online");
                    joinedParticipants.add(item);

                    if ("online".equalsIgnoreCase(status)) {
                        onlineCount++;
                    }
                }

                int totalJoined = joinedParticipants.size();
                tvRoomCode.setText("ROOM " + roomCode.toUpperCase() + " • 👥 " + totalJoined + " Joined (" + onlineCount + " Online)");
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {}
        });
    }

    private void showParticipantsDialog() {
        if (joinedParticipants.isEmpty()) {
            Toast.makeText(this, "No participants have joined this room yet.", Toast.LENGTH_SHORT).show();
            return;
        }

        BottomSheetDialog dialog = new BottomSheetDialog(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(40, 40, 40, 40);

        TextView title = new TextView(this);
        title.setText("👥 Joined Participants (" + joinedParticipants.size() + ")");
        title.setTextSize(18);
        title.setTextColor(0xFFFFFFFF);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        title.setPadding(0, 0, 0, 24);
        layout.addView(title);

        for (Map<String, Object> p : joinedParticipants) {
            String name = (String) p.get("name");
            String status = (String) p.get("status");

            TextView tv = new TextView(this);
            tv.setText("• " + name + ("online".equals(status) ? "  🟢 Online" : "  ⚪ Offline"));
            tv.setTextColor(0xFFE8E4F0);
            tv.setTextSize(15);
            tv.setPadding(0, 12, 0, 12);
            layout.addView(tv);
        }

        dialog.setContentView(layout);
        dialog.show();
    }

    private void loadFallbackMockData() {
        slideList.clear();
        slideList.add(new SlideModel(1, "Introduction to Faith", "Faith is the substance of things hoped for, the evidence of things not seen."));
        slideList.add(new SlideModel(2, "The Process of Refining", "Just as gold is refined in fire, our endurance is tested through trials."));
        slideList.add(new SlideModel(3, "Community & Perseverance", "We walk together, encouraging one another in love and good works."));
        slideList.add(new SlideModel(4, "Conclusion", "Persevere with joy knowing that trials produce steadfastness."));

        setupProgressTrack(slideList.size());
        updateSlideUI();
    }

    private void showSlideMenu() {
        if (slideList.isEmpty()) {
            Toast.makeText(this, "No slides available", Toast.LENGTH_SHORT).show();
            return;
        }

        BottomSheetDialog dialog = new BottomSheetDialog(this);
        View dialogView = getLayoutInflater().inflate(R.layout.dialog_reorder_slides, null);
        dialog.setContentView(dialogView);

        RecyclerView rvReorder = dialogView.findViewById(R.id.rvReorderSlides);
        Button btnSaveOrder = dialogView.findViewById(R.id.btnSaveOrder);

        List<SlideModel> tempReorderList = new ArrayList<>(slideList);
        SlideReorderAdapter adapter = new SlideReorderAdapter(tempReorderList);

        adapter.setOnSlideClickListener(new SlideReorderAdapter.OnSlideClickListener() {
            @Override
            public void onSlideClick(int position) {
                currentSlideIndex = position;
                roomRef.child("currentSlideIndex").setValue(currentSlideIndex);
                firebaseCon.clearActiveModule(roomCode);
                updateSlideUI();
                dialog.dismiss();
            }

            @Override
            public void onEditClick(int position) {
                // Keep menu open, but open edit dialog over it
                launchEditSlideDialogAt(position);
            }
        });

        rvReorder.setLayoutManager(new LinearLayoutManager(this));
        rvReorder.setAdapter(adapter);

        Button btnEndSession = dialogView.findViewById(R.id.btnEndSession);
        if (btnEndSession != null) {
            btnEndSession.setOnClickListener(v -> {
                new androidx.appcompat.app.AlertDialog.Builder(this)
                        .setTitle("End Session?")
                        .setMessage("This will close the room for all participants and end the presentation.")
                        .setPositiveButton("End Session", (dialog1, which) -> {
                            roomRef.child("Status").setValue("inactive");
                            firebaseCon.clearActiveModule(roomCode);
                            
                            // Also clear the session locally for the host
                            session_manager sm = new session_manager(this);
                            sm.createSession(null);

                            dialog.dismiss();
                            finish();
                        })
                        .setNegativeButton("Cancel", null)
                        .show();
            });
        }

        ItemTouchHelper touchHelper = new ItemTouchHelper(new SlideReorderAdapter.TouchHelperCallback(adapter));
        touchHelper.attachToRecyclerView(rvReorder);

        btnSaveOrder.setOnClickListener(v -> {
            slideList.clear();
            slideList.addAll(tempReorderList);
            for (int i = 0; i < slideList.size(); i++) {
                slideList.get(i).setSlideNumber(i + 1);
            }
            roomRef.child("slides").setValue(slideList);
            currentSlideIndex = 0;
            firebaseCon.clearActiveModule(roomCode);
            roomRef.child("currentSlideIndex").setValue(0);

            setupProgressTrack(slideList.size());
            updateSlideUI();
            dialog.dismiss();
            Toast.makeText(this, "Slide order updated", Toast.LENGTH_SHORT).show();
        });

        setupFullScreenBottomSheet(dialog);
        dialog.show();
    }

    private void checkForActiveModules() {
        if (roomRef == null || slideList.isEmpty()) return;

        roomRef.child("slides").child(String.valueOf(currentSlideIndex))
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        currentPoll = null;
                        currentQuiz = null;
                        currentOpenQuestion = null;

                        // 1. Check AI-generated embedded slide modules
                        if (snapshot.hasChild("ai_modules")) {
                            DataSnapshot aiSnap = snapshot.child("ai_modules");
                            if (aiSnap.hasChild("poll")) {
                                currentPoll = aiSnap.child("poll").getValue(ModuleModel.class);
                            }
                            if (aiSnap.hasChild("quiz")) {
                                currentQuiz = aiSnap.child("quiz").getValue(ModuleModel.class);
                            }
                            if (aiSnap.hasChild("open_question")) {
                                DataSnapshot qSnap = aiSnap.child("open_question");
                                if (qSnap.getValue() instanceof String) {
                                    currentOpenQuestion = new ModuleModel("open_question", qSnap.getValue(String.class), null);
                                } else {
                                    currentOpenQuestion = qSnap.getValue(ModuleModel.class);
                                    if (currentOpenQuestion != null) currentOpenQuestion.setType("open_question");
                                }
                            }
                        }

                        // 2. Fallback check for manual modules
                        if (currentPoll == null && snapshot.child("manual_modules").hasChild("poll")) {
                            currentPoll = snapshot.child("manual_modules").child("poll").getValue(ModuleModel.class);
                        }
                        if (currentQuiz == null && snapshot.child("manual_modules").hasChild("quiz")) {
                            currentQuiz = snapshot.child("manual_modules").child("quiz").getValue(ModuleModel.class);
                        }
                        if (currentOpenQuestion == null && snapshot.child("manual_modules").hasChild("open_question")) {
                            DataSnapshot qSnap = snapshot.child("manual_modules").child("open_question");
                            if (qSnap.getValue() instanceof String) {
                                currentOpenQuestion = new ModuleModel("open_question", qSnap.getValue(String.class), null);
                            } else {
                                currentOpenQuestion = qSnap.getValue(ModuleModel.class);
                                if (currentOpenQuestion != null) currentOpenQuestion.setType("open_question");
                            }
                        }

                        // 3. Fallback check to legacy modules node
                        if (currentPoll == null && snapshot.child("modules").hasChild("poll")) {
                            currentPoll = snapshot.child("modules").child("poll").getValue(ModuleModel.class);
                        }
                        if (currentQuiz == null && snapshot.child("modules").hasChild("quiz")) {
                            currentQuiz = snapshot.child("modules").child("quiz").getValue(ModuleModel.class);
                        }
                        if (currentOpenQuestion == null && snapshot.child("modules").hasChild("open_question")) {
                            DataSnapshot qSnap = snapshot.child("modules").child("open_question");
                            if (qSnap.getValue() instanceof String) {
                                currentOpenQuestion = new ModuleModel("open_question", qSnap.getValue(String.class), null);
                            } else {
                                currentOpenQuestion = qSnap.getValue(ModuleModel.class);
                                if (currentOpenQuestion != null) currentOpenQuestion.setType("open_question");
                            }
                        }

                        updateModuleButtons();
                        renderActiveModule();
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {}
                });
    }

    private void updateModuleButtons() {
        if (btnTriggerPoll != null) {
            btnTriggerPoll.setVisibility(currentPoll != null ? View.VISIBLE : View.GONE);
        }
        if (btnTriggerQuiz != null) {
            btnTriggerQuiz.setVisibility(currentQuiz != null ? View.VISIBLE : View.GONE);
        }
        if (btnTriggerOpenQuestion != null) {
            btnTriggerOpenQuestion.setVisibility(currentOpenQuestion != null ? View.VISIBLE : View.GONE);
        }
    }


    private void launchEditSlideDialogAt(int index) {
        if (slideList.isEmpty() || index < 0 || index >= slideList.size()) return;

        SlideModel targetSlide = slideList.get(index);

        BottomSheetDialog dialog = new BottomSheetDialog(this);
        View dialogView = getLayoutInflater().inflate(R.layout.dialog_edit_slide, null);
        dialog.setContentView(dialogView);

        EditText etTitle = dialogView.findViewById(R.id.etEditSlideTitle);
        EditText etContent = dialogView.findViewById(R.id.etEditSlideContent);
        Button btnUpdate = dialogView.findViewById(R.id.btnUpdateSlide);

        etTitle.setText(targetSlide.getTitle());
        etContent.setText(targetSlide.getContent());

        btnUpdate.setOnClickListener(v -> {
            String newTitle = etTitle.getText().toString().trim();
            String newContent = etContent.getText().toString().trim();

            if (newTitle.isEmpty()) {
                Toast.makeText(this, "Title cannot be empty", Toast.LENGTH_SHORT).show();
                return;
            }

            targetSlide.setTitle(newTitle);
            targetSlide.setContent(newContent);

            // Update Firebase
            roomRef.child("slides").child(String.valueOf(index)).setValue(targetSlide)
                .addOnSuccessListener(aVoid -> {
                    Toast.makeText(this, "Slide " + (index + 1) + " updated!", Toast.LENGTH_SHORT).show();
                    if (index == currentSlideIndex) {
                        updateSlideUI();
                    }
                    dialog.dismiss();
                })
                .addOnFailureListener(e -> Toast.makeText(this, "Update failed: " + e.getMessage(), Toast.LENGTH_SHORT).show());
        });

        setupFullScreenBottomSheet(dialog);
        dialog.show();
    }

    private void renderActiveModule() {
        if (moduleContainer == null) return;
        moduleContainer.removeAllViews();
        moduleContainer.setVisibility(View.GONE);

        // Reset visibility of slide content
        tvSlideTitle.setVisibility(View.VISIBLE);
        tvSlideContent.setVisibility(View.VISIBLE);

        ModuleModel active = null;
        String badge = "";

        if (currentPoll != null) {
            active = currentPoll;
            badge = "ACTIVE POLL";
        } else if (currentQuiz != null) {
            active = currentQuiz;
            badge = "ACTIVE QUIZ";
        } else if (currentOpenQuestion != null) {
            active = currentOpenQuestion;
            badge = "ACTIVE QUESTION";
        }

        if (active != null) {
            View view = getLayoutInflater().inflate(R.layout.dialog_host_module, moduleContainer, false);
            TextView tvBadge = view.findViewById(R.id.tvModuleBadge);
            TextView tvQuestion = view.findViewById(R.id.tvModuleQuestion);
            LinearLayout optionsList = view.findViewById(R.id.optionsContainer);
            View btnClose = view.findViewById(R.id.btnCloseModule);

            if (tvBadge != null) tvBadge.setText(badge);
            if (tvQuestion != null) tvQuestion.setText(active.getQuestion());

            // Ensure title and content remain visible for context
            tvSlideTitle.setVisibility(View.VISIBLE);
            tvSlideContent.setVisibility(View.VISIBLE);

            if (optionsList != null && active.getOptions() != null) {
                optionsList.removeAllViews();
                for (String opt : active.getOptions()) {
                    TextView tvOpt = new TextView(this);
                    tvOpt.setText(opt);
                    tvOpt.setTextColor(0xFFE8E4F0);
                    tvOpt.setTextSize(16);
                    tvOpt.setGravity(Gravity.CENTER);
                    tvOpt.setPadding(40, 24, 40, 24);
                    
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT, 
                            LinearLayout.LayoutParams.WRAP_CONTENT
                    );
                    lp.setMargins(0, 0, 0, 16);
                    tvOpt.setLayoutParams(lp);
                    tvOpt.setBackgroundResource(R.drawable.bg_interactive_option);

                    optionsList.addView(tvOpt);
                }
            }

            if (btnClose != null) {
                btnClose.setOnClickListener(v -> {
                    firebaseCon.clearActiveModule(roomCode);
                    moduleContainer.setVisibility(View.GONE);
                    tvSlideTitle.setVisibility(View.VISIBLE);
                    tvSlideContent.setVisibility(View.VISIBLE);
                });
            }

            // Allow Host to participate
            renderHostInteraction(view, active, (currentPoll != null ? "poll" : (currentQuiz != null ? "quiz" : "open_question")));

            moduleContainer.addView(view);
            moduleContainer.setVisibility(View.VISIBLE);
        }
    }

    private void renderHostInteraction(View view, ModuleModel active, String type) {
        LinearLayout optionsList = view.findViewById(R.id.optionsContainer);
        Button btnSubmit = new Button(this);
        btnSubmit.setText("Submit My Response (Host)");
        btnSubmit.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xFF1B602A));
        btnSubmit.setTextColor(android.graphics.Color.WHITE);
        
        LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnParams.setMargins(0, 20, 0, 0);
        btnSubmit.setLayoutParams(btnParams);

        final List<View> optionViews = new ArrayList<>();

        if ("poll".equals(type) || "quiz".equals(type)) {
            if (optionsList != null) {
                for (int i = 0; i < optionsList.getChildCount(); i++) {
                    View optView = optionsList.getChildAt(i);
                    optionViews.add(optView);
                    optView.setOnClickListener(v -> {
                        for (View other : optionViews) {
                            other.setBackgroundResource(R.drawable.bg_interactive_option);
                            other.setTag(null);
                        }
                        v.setBackgroundColor(0xFF1B602A);
                        v.setTag("SELECTED");
                    });
                }
            }
        } else if ("open_question".equals(type)) {
            optionsList.removeAllViews();
            EditText etAnswer = new EditText(this);
            etAnswer.setHint("Host, type your reflection here...");
            etAnswer.setHintTextColor(0xFF8A8299);
            etAnswer.setTextColor(0xFFFFFFFF);
            etAnswer.setBackgroundResource(R.drawable.bg_interactive_option);
            etAnswer.setPadding(40, 40, 40, 40);
            etAnswer.setGravity(Gravity.TOP);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dpToPx(100));
            etAnswer.setLayoutParams(lp);
            optionsList.addView(etAnswer);
            btnSubmit.setTag(etAnswer);
        }

        btnSubmit.setOnClickListener(v -> {
            String answer = "";
            int selectedIndex = -1;

            if ("poll".equals(type) || "quiz".equals(type)) {
                for (int i = 0; i < optionViews.size(); i++) {
                    View opt = optionViews.get(i);
                    if ("SELECTED".equals(opt.getTag())) {
                        answer = ((TextView) opt).getText().toString();
                        selectedIndex = i;
                        break;
                    }
                }
            } else {
                EditText et = (EditText) btnSubmit.getTag();
                if (et != null) answer = et.getText().toString().trim();
            }

            if (answer.isEmpty()) {
                Toast.makeText(this, "Please provide an answer first", Toast.LENGTH_SHORT).show();
                return;
            }

            Map<String, Object> response = new HashMap<>();
            response.put("type", type);
            response.put("answer", answer);
            response.put("selectedIndex", selectedIndex);
            response.put("isHost", true);
            response.put("timestamp", System.currentTimeMillis());

            if ("quiz".equals(type) && active != null) {
                boolean isCorrect = false;
                int correctIdx = active.getCorrectAnswerIndex();
                String correctStr = active.getCorrectAnswer();

                if (correctIdx >= 0) {
                    isCorrect = (selectedIndex == correctIdx);
                } else if (correctStr != null) {
                    isCorrect = answer.equalsIgnoreCase(correctStr);
                }
                response.put("isCorrect", isCorrect);
            }

            // Check if already submitted for this slide
            roomRef.child("responses")
                    .child(String.valueOf(currentSlideIndex))
                    .child("HOST_" + roomCode)
                    .setValue(response)
                    .addOnSuccessListener(aVoid -> {
                        Toast.makeText(this, "Host response recorded!", Toast.LENGTH_SHORT).show();
                        btnSubmit.setEnabled(false);
                        btnSubmit.setText("✓ Response Recorded");
                    });
        });

        optionsList.addView(btnSubmit);
    }

    private void launchPollDialog() {
        BottomSheetDialog dialog = new BottomSheetDialog(this);
        View dialogView = getLayoutInflater().inflate(R.layout.polls_activity, null);
        dialog.setContentView(dialogView);

        EditText etQuestion = dialogView.findViewById(R.id.et_question);
        TextView tvCharCount = dialogView.findViewById(R.id.tv_char_count);
        LinearLayout optionsContainer = dialogView.findViewById(R.id.options_container);
        View btnAddOption = dialogView.findViewById(R.id.btn_add_option);
        View btnPublish = dialogView.findViewById(R.id.btn_publish);

        if (currentPoll != null) {
            if (currentPoll.getQuestion() != null) {
                etQuestion.setText(currentPoll.getQuestion());
                if (tvCharCount != null) {
                    tvCharCount.setText(currentPoll.getQuestion().length() + " / 200");
                }
            }

            List<String> options = currentPoll.getOptions();
            if (options != null && !options.isEmpty() && optionsContainer != null) {
                optionsContainer.removeAllViews();
                for (int i = 0; i < options.size(); i++) {
                    addOptionRowToContainer(optionsContainer, i + 1, options.get(i));
                }
            }
        }

        etQuestion.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                if (tvCharCount != null) {
                    tvCharCount.setText(s.length() + " / 200");
                }
            }
            @Override
            public void afterTextChanged(Editable s) {}
        });

        if (btnAddOption != null && optionsContainer != null) {
            btnAddOption.setOnClickListener(v -> {
                int count = optionsContainer.getChildCount() + 1;
                addOptionRowToContainer(optionsContainer, count, "");
            });
        }

        if (btnPublish != null) {
            btnPublish.setOnClickListener(v -> {
                String question = etQuestion.getText().toString().trim();
                if (question.isEmpty()) {
                    Toast.makeText(this, "Please enter a question", Toast.LENGTH_SHORT).show();
                    return;
                }

                List<String> options = new ArrayList<>();
                if (optionsContainer != null) {
                    for (int i = 0; i < optionsContainer.getChildCount(); i++) {
                        View row = optionsContainer.getChildAt(i);
                        if (row instanceof LinearLayout) {
                            LinearLayout rowLayout = (LinearLayout) row;
                            for (int j = 0; j < rowLayout.getChildCount(); j++) {
                                View child = rowLayout.getChildAt(j);
                                if (child instanceof EditText) {
                                    String text = ((EditText) child).getText().toString().trim();
                                    if (!text.isEmpty()) options.add(text);
                                }
                            }
                        }
                    }
                }

                publishModule("poll", question, options);
                dialog.dismiss();
            });
        }

        setupFullScreenBottomSheet(dialog);
        dialog.show();
    }

    private void addOptionRowToContainer(LinearLayout container, int index, String textValue) {
        LinearLayout optionRow = new LinearLayout(this);
        optionRow.setOrientation(LinearLayout.HORIZONTAL);
        optionRow.setPadding(12, 8, 12, 8);
        optionRow.setBackgroundResource(android.R.color.transparent);

        int height = (int) (52 * getResources().getDisplayMetrics().density);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, height);
        lp.setMargins(0, 0, 0, (int) (10 * getResources().getDisplayMetrics().density));
        optionRow.setLayoutParams(lp);

        TextView numText = new TextView(this);
        numText.setLayoutParams(new LinearLayout.LayoutParams((int) (36 * getResources().getDisplayMetrics().density), LinearLayout.LayoutParams.MATCH_PARENT));
        numText.setGravity(Gravity.CENTER);
        numText.setText(String.valueOf(index));
        numText.setTextColor(0xFF1B602A);
        numText.setTypeface(null, android.graphics.Typeface.BOLD);

        EditText optionInput = new EditText(this);
        optionInput.setLayoutParams(new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        optionInput.setBackground(null);
        optionInput.setTextSize(14);

        if (textValue != null && !textValue.isEmpty()) {
            optionInput.setText(textValue);
        } else {
            optionInput.setHint("Option " + index);
        }

        optionRow.addView(numText);
        optionRow.addView(optionInput);
        container.addView(optionRow);
    }

    private void launchQuizDialog() {
        BottomSheetDialog dialog = new BottomSheetDialog(this);
        View dialogView = getLayoutInflater().inflate(R.layout.quiz_creation_activity, null);
        dialog.setContentView(dialogView);

        EditText etQuestion = dialogView.findViewById(R.id.question_input);
        EditText txtChoice1 = dialogView.findViewById(R.id.txtChoice1);
        EditText txtChoice2 = dialogView.findViewById(R.id.txtChoice2);
        EditText txtChoice3 = dialogView.findViewById(R.id.txtChoice3);
        EditText txtChoice4 = dialogView.findViewById(R.id.txtChoice4);
        TextView tvQuestionsAdded = dialogView.findViewById(R.id.questionsAddedText);
        Button btnAdd = dialogView.findViewById(R.id.add_button);
        Button btnPublish = dialogView.findViewById(R.id.publish_button);
        TextView counterView = dialogView.findViewById(R.id.counterView);
        ProgressBar progressBar = dialogView.findViewById(R.id.progressBar);

        if (currentQuiz != null) {
            if (currentQuiz.getQuestion() != null) etQuestion.setText(currentQuiz.getQuestion());
            List<String> options = currentQuiz.getOptions();
            if (options != null) {
                if (options.size() > 0 && txtChoice1 != null) txtChoice1.setText(options.get(0));
                if (options.size() > 1 && txtChoice2 != null) txtChoice2.setText(options.get(1));
                if (options.size() > 2 && txtChoice3 != null) txtChoice3.setText(options.get(2));
                if (options.size() > 3 && txtChoice4 != null) txtChoice4.setText(options.get(3));
            }
        }

        CountDownTimer timer = new CountDownTimer(30000, 1000) {
            @Override
            public void onTick(long millisUntilFinished) {
                if (counterView != null) counterView.setText(String.valueOf(millisUntilFinished / 1000));
                if (progressBar != null) progressBar.setProgress((int) (millisUntilFinished / 300));
            }

            @Override
            public void onFinish() {
                if (counterView != null) counterView.setText("0");
            }
        };
        timer.start();

        final List<Map<String, Object>> quizQuestionsList = new ArrayList<>();

        final int[] selectedCorrectIndex = {0};
        View choice1View = dialogView.findViewById(R.id.choice1);
        View choice2View = dialogView.findViewById(R.id.choice2);
        View choice3View = dialogView.findViewById(R.id.choice3);
        View choice4View = dialogView.findViewById(R.id.choice4);

        ImageView imgChoice1 = dialogView.findViewById(R.id.imgChoice1);
        ImageView imgChoice2 = dialogView.findViewById(R.id.imgChoice2);
        ImageView imgChoice3 = dialogView.findViewById(R.id.imgChoice3);
        ImageView imgChoice4 = dialogView.findViewById(R.id.imgChoice4);

        Runnable updateChoiceSelection = () -> {
            if (imgChoice1 != null) imgChoice1.setImageResource(selectedCorrectIndex[0] == 0 ? R.drawable.ic_check_circle : R.drawable.ic_circle_outline);
            if (imgChoice2 != null) imgChoice2.setImageResource(selectedCorrectIndex[0] == 1 ? R.drawable.ic_check_circle : R.drawable.ic_circle_outline);
            if (imgChoice3 != null) imgChoice3.setImageResource(selectedCorrectIndex[0] == 2 ? R.drawable.ic_check_circle : R.drawable.ic_circle_outline);
            if (imgChoice4 != null) imgChoice4.setImageResource(selectedCorrectIndex[0] == 3 ? R.drawable.ic_check_circle : R.drawable.ic_circle_outline);
        };
        updateChoiceSelection.run();

        if (choice1View != null) choice1View.setOnClickListener(v -> { selectedCorrectIndex[0] = 0; updateChoiceSelection.run(); });
        if (choice2View != null) choice2View.setOnClickListener(v -> { selectedCorrectIndex[0] = 1; updateChoiceSelection.run(); });
        if (choice3View != null) choice3View.setOnClickListener(v -> { selectedCorrectIndex[0] = 2; updateChoiceSelection.run(); });
        if (choice4View != null) choice4View.setOnClickListener(v -> { selectedCorrectIndex[0] = 3; updateChoiceSelection.run(); });

        if (btnAdd != null) {
            btnAdd.setOnClickListener(v -> {
                String question = etQuestion.getText().toString().trim();
                if (question.isEmpty()) {
                    Toast.makeText(this, "Enter a question first", Toast.LENGTH_SHORT).show();
                    return;
                }

                List<String> options = new ArrayList<>();
                if (txtChoice1 != null && !txtChoice1.getText().toString().trim().isEmpty())
                    options.add(txtChoice1.getText().toString().trim());
                if (txtChoice2 != null && !txtChoice2.getText().toString().trim().isEmpty())
                    options.add(txtChoice2.getText().toString().trim());
                if (txtChoice3 != null && !txtChoice3.getText().toString().trim().isEmpty())
                    options.add(txtChoice3.getText().toString().trim());
                if (txtChoice4 != null && !txtChoice4.getText().toString().trim().isEmpty())
                    options.add(txtChoice4.getText().toString().trim());

                Map<String, Object> qMap = new HashMap<>();
                qMap.put("question", question);
                qMap.put("options", options);
                qMap.put("correctAnswerIndex", selectedCorrectIndex[0]);
                quizQuestionsList.add(qMap);

                etQuestion.setText("");
                if (txtChoice1 != null) txtChoice1.setText("");
                if (txtChoice2 != null) txtChoice2.setText("");
                if (txtChoice3 != null) txtChoice3.setText("");
                if (txtChoice4 != null) txtChoice4.setText("");

                if (tvQuestionsAdded != null) tvQuestionsAdded.setText(quizQuestionsList.size() + " questions added");
                Toast.makeText(this, "Question added", Toast.LENGTH_SHORT).show();
            });
        }

        if (btnPublish != null) {
            btnPublish.setOnClickListener(v -> {
                String question = etQuestion.getText().toString().trim();
                if (!question.isEmpty()) {
                    List<String> options = new ArrayList<>();
                    if (txtChoice1 != null && !txtChoice1.getText().toString().trim().isEmpty())
                        options.add(txtChoice1.getText().toString().trim());
                    if (txtChoice2 != null && !txtChoice2.getText().toString().trim().isEmpty())
                        options.add(txtChoice2.getText().toString().trim());
                    if (txtChoice3 != null && !txtChoice3.getText().toString().trim().isEmpty())
                        options.add(txtChoice3.getText().toString().trim());
                    if (txtChoice4 != null && !txtChoice4.getText().toString().trim().isEmpty())
                        options.add(txtChoice4.getText().toString().trim());
                    firebaseCon.publishManualModule(roomCode, currentSlideIndex, "quiz", question, options, selectedCorrectIndex[0]);
                } else if (!quizQuestionsList.isEmpty()) {
                    roomRef.child("slides").child(String.valueOf(currentSlideIndex)).child("manual_modules").child("quiz").setValue(quizQuestionsList);
                    firebaseCon.setActiveModule(roomCode, "quiz", "manual");
                    Toast.makeText(this, "Quiz published", Toast.LENGTH_SHORT).show();
                }
                timer.cancel();
                dialog.dismiss();
            });
        }

        setupFullScreenBottomSheet(dialog);
        dialog.show();
    }

    private void launchOpenQuestionDialog() {
        BottomSheetDialog dialog = new BottomSheetDialog(this);
        View dialogView = getLayoutInflater().inflate(R.layout.openened_question_creation_activity, null);
        dialog.setContentView(dialogView);

        ImageButton backButton = dialogView.findViewById(R.id.backButton);
        EditText etQuestionareField = dialogView.findViewById(R.id.questionare_field);
        TextView tvQuestionsAdded = dialogView.findViewById(R.id.questionsAddedText);
        Button btnAdd = dialogView.findViewById(R.id.button2);
        Button btnPublish = dialogView.findViewById(R.id.button3);

        if (currentOpenQuestion != null && etQuestionareField != null) {
            etQuestionareField.setText(currentOpenQuestion.getQuestion());
        }

        if (backButton != null) {
            backButton.setOnClickListener(v -> dialog.dismiss());
        }

        final List<String> openQuestionsList = new ArrayList<>();

        if (btnAdd != null) {
            btnAdd.setOnClickListener(v -> {
                String question = etQuestionareField.getText().toString().trim();
                if (question.isEmpty()) {
                    Toast.makeText(this, "Please enter a question", Toast.LENGTH_SHORT).show();
                    return;
                }
                openQuestionsList.add(question);
                etQuestionareField.setText("");
                if (tvQuestionsAdded != null) tvQuestionsAdded.setText(openQuestionsList.size() + " questions added");
                Toast.makeText(this, "Question added", Toast.LENGTH_SHORT).show();
            });
        }

        if (btnPublish != null) {
            btnPublish.setOnClickListener(v -> {
                String question = etQuestionareField.getText().toString().trim();
                if (!question.isEmpty()) {
                    publishModule("open_question", question, null);
                } else if (!openQuestionsList.isEmpty()) {
                    roomRef.child("slides").child(String.valueOf(currentSlideIndex)).child("manual_modules").child("open_question").setValue(openQuestionsList);
                    firebaseCon.setActiveModule(roomCode, "open_question", "manual");
                    Toast.makeText(this, "Open question published", Toast.LENGTH_SHORT).show();
                }
                dialog.dismiss();
            });
        }

        setupFullScreenBottomSheet(dialog);
        dialog.show();
    }

    private void publishModule(String type, String question, List<String> options) {
        firebaseCon.publishManualModule(roomCode, currentSlideIndex, type, question, options);

        Toast.makeText(this, type.replace("_", " ").toUpperCase() + " published", Toast.LENGTH_SHORT).show();
        checkForActiveModules();
    }

    private void setupProgressTrack(int totalSlides) {
        progressTrack.removeAllViews();
        int marginPx = (int) (4 * getResources().getDisplayMetrics().density);

        for (int i = 0; i < totalSlides; i++) {
            View segment = new View(this);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    0,
                    (int) (5 * getResources().getDisplayMetrics().density),
                    1.0f
            );
            if (i < totalSlides - 1) {
                lp.setMarginEnd(marginPx);
            }
            segment.setLayoutParams(lp);
            segment.setBackgroundResource(i <= currentSlideIndex ? R.drawable.bg_progress_fill : R.drawable.bg_progress_track);
            progressTrack.addView(segment);
        }
    }

    private void navigateSlide(int direction) {
        int targetIndex = currentSlideIndex + direction;
        if (targetIndex >= 0 && targetIndex < slideList.size()) {
            currentSlideIndex = targetIndex;
            firebaseCon.clearActiveModule(roomCode);
            updateSlideUI();
            roomRef.child("currentSlideIndex").setValue(currentSlideIndex);
        }
    }

    private void updateSlideUI() {
        if (slideList.isEmpty()) return;

        if (currentSlideIndex < 0 || currentSlideIndex >= slideList.size()) {
            currentSlideIndex = 0;
        }

        SlideModel currentSlide = slideList.get(currentSlideIndex);
        if (currentSlide.getTitle() != null) {
            tvSlideTitle.setText(currentSlide.getTitle());
        } else {
            tvSlideTitle.setText("");
        }

        if (currentSlide.getContent() != null) {
            tvSlideContent.setText(currentSlide.getContent());
        } else {
            tvSlideContent.setText("");
        }

        String formattedIndex = String.format("%02d", currentSlideIndex + 1);
        String formattedTotal = String.format("%02d", slideList.size());

        tvSlideEyebrow.setText(formattedIndex);
        tvSlideTracker.setText(formattedIndex + " / " + formattedTotal);

        int totalTrackSegments = progressTrack.getChildCount();
        for (int i = 0; i < totalTrackSegments; i++) {
            View segment = progressTrack.getChildAt(i);
            if (i <= currentSlideIndex) {
                segment.setBackgroundResource(R.drawable.bg_progress_fill);
            } else {
                segment.setBackgroundResource(R.drawable.bg_progress_track);
            }
        }

        boolean hasPrev = currentSlideIndex > 0;
        boolean hasNext = currentSlideIndex < slideList.size() - 1;

        btnPrev.setVisibility(View.VISIBLE);
        btnNext.setVisibility(View.VISIBLE);
        btnPrev.setEnabled(hasPrev);
        btnNext.setEnabled(hasNext);
        btnPrev.setAlpha(hasPrev ? 1.0f : 0.25f);
        btnNext.setAlpha(hasNext ? 1.0f : 0.25f);

        android.util.Log.d("HOST_SYNC", "Updating Room Code " + roomCode + " to Slide Index: " + currentSlideIndex);
        roomRef.child("currentSlideIndex").setValue(currentSlideIndex)
                .addOnFailureListener(e -> android.util.Log.e("HOST_SYNC", "Failed to update slide index: " + e.getMessage()));

        checkForActiveModules();
    }

    private void setupFullScreenBottomSheet(BottomSheetDialog dialog) {
        dialog.setOnShowListener(dialogInterface -> {
            BottomSheetDialog d = (BottomSheetDialog) dialogInterface;
            FrameLayout bottomSheet = d.findViewById(com.google.android.material.R.id.design_bottom_sheet);
            if (bottomSheet != null) {
                com.google.android.material.bottomsheet.BottomSheetBehavior<FrameLayout> behavior =
                        com.google.android.material.bottomsheet.BottomSheetBehavior.from(bottomSheet);
                behavior.setState(com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED);
                behavior.setSkipCollapsed(true);
            }
        });
    }

    private int dpToPx(float dp) {
        return (int) (dp * getResources().getDisplayMetrics().density + 0.5f);
    }
}