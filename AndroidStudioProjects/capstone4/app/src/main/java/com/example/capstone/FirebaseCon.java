package com.example.capstone;

import androidx.annotation.NonNull;
import android.util.Log;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.ai.java.GenerativeModelFutures;
import com.google.firebase.ai.type.Content;
import com.google.firebase.ai.type.GenerateContentResponse;
import com.google.firebase.ai.type.GenerativeBackend;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import org.mindrot.jbcrypt.BCrypt;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class FirebaseCon {

    private final DatabaseReference root;

    public FirebaseCon() {
        // Pointing to our regional db instance in SG
        root = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app").getReference();
    }

    // Direct access to raw database reference
    public DatabaseReference getRootRef() {
        return root;
    }


    // Handlers for async responses
    public interface register_callback {
        void onSuccess();
        void onFailure(String message);
    }

    public interface response_listener_callback {
        void onResponseReceived(DataSnapshot responseSnapshot);
        void onError(String message);
    }

    public interface room_creation_callback {
        void onSuccess(String roomCode, String activityType);
        void onFailure(String message);
    }

    public interface polls_choices_callback {
        void onChoicesReceived(List<String> choices);
        void onError(String message);
    }

    public interface poll_question_callback {
        void onQuestionReceived(String question);
    }

    public interface quiz_callback {
        void onQuizReceived(List<QuestionModel> quiz);
        void onError(String message);
    }

    public interface quiz_time_limit_callback {
        void onTimeLimitReceived(int seconds);
    }

    public interface quiz_score_callback {
        void onScoresReceived(List<ParticipantScoreModel> scores);
        void onError(String message);
    }

    public interface open_answers_callback {
        void onAnswersReceived(Map<String, List<String>> userAnswersMap);
        void onError(String message);
    }

    public interface bible_callback {
        void onBibleVerseReceived(String verse, List<String> books);
        void onError(String message);
    }

    public interface bible_verses_callback {
        void onVersesReceived(List<BibleverseModel> verses);
        void onError(String message);
    }

    public interface slides_callback {
        void onSlidesReceived(List<SlideModel> slides);
        void onError(String message);
    }

    // --- NEW MODULE CALLBACKS ---

    public interface active_module_callback {
        void onModuleReceived(String type, String source);
        void onModuleCleared();
        void onError(String message);
    }

    public interface module_details_callback {
        void onModuleLoaded(ModuleModel module);
        void onError(String message);
    }

    public interface current_slide_callback {
        void onSlideIndexChanged(int slideIndex);
    }

    public interface check_response_callback {
        void onResponseExists(boolean exists);
    }


    // --- POLL STUFF ---

    // Push poll question
    public void savePollQuestion(String roomCode, String question) {
        root.child("rooms").child(roomCode).child("pollQuestion").setValue(question);
    }

    // Keep checking for question changes in real-time
    public void listenForPollQuestion(String roomCode, poll_question_callback callback) {
        root.child("rooms").child(roomCode).child("pollQuestion")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        String question = snapshot.getValue(String.class);
                        callback.onQuestionReceived(question != null ? question : "");
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onQuestionReceived("");
                    }
                });
    }

    // Save student response under room node
    public void submitResponse(String roomCode, String userID, String answer) {
        if (roomCode == null || userID == null) return;
        HashMap<String, Object> responseMap = new HashMap<>();
        responseMap.put("userID", userID);
        responseMap.put("answer", answer);
        responseMap.put("type", "poll");
        responseMap.put("timestamp", System.currentTimeMillis());

        root.child("rooms").child(roomCode).child("responses").child(userID).setValue(responseMap);
    }

    // Streams incoming votes back to the host screen
    public void startListeningForResponses(String roomCode, response_listener_callback callback) {
        root.child("rooms").child(roomCode).child("responses")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        callback.onResponseReceived(snapshot);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // Push host choices to Firebase
    public void savePollChoices(String roomCode, List<String> choices, room_creation_callback callback) {
        root.child("rooms").child(roomCode).child("choices").setValue(choices)
                .addOnSuccessListener(aVoid -> callback.onSuccess(roomCode, "polls"))
                .addOnFailureListener(e -> callback.onFailure(e.getMessage()));
    }

    // Fetch poll choices for student UI
    public void listenForPollChoices(String roomCode, polls_choices_callback callback) {
        root.child("rooms").child(roomCode).child("choices")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        List<String> choicesList = new ArrayList<>();
                        if (snapshot.exists()) {
                            for (DataSnapshot choiceSnap : snapshot.getChildren()) {
                                String choice = choiceSnap.getValue(String.class);
                                if (choice != null) {
                                    choicesList.add(choice);
                                }
                            }
                        }
                        callback.onChoicesReceived(choicesList);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // --- AUTHENTICATION ---

    // Signup logic using Firebase Authentication and Realtime Database user profile
    public void registerUser(String email, String credential, String provider, register_callback callback) {
        if ("manual".equals(provider)) {
            FirebaseAuth.getInstance().createUserWithEmailAndPassword(email, credential)
                    .addOnCompleteListener(task -> {
                        if (task.isSuccessful() && task.getResult() != null && task.getResult().getUser() != null) {
                            String userID = task.getResult().getUser().getUid();
                            HashMap<String, Object> userMap = new HashMap<>();
                            userMap.put("userID", userID);
                            userMap.put("email", email);
                            userMap.put("provider", provider);
                            userMap.put("hasAccepted", false);

                            root.child("users").child(userID).setValue(userMap)
                                    .addOnSuccessListener(aVoid -> {
                                        FirebaseAuth.getInstance().signOut();
                                        callback.onSuccess();
                                    })
                                    .addOnFailureListener(e -> callback.onFailure(e.getMessage()));
                        } else {
                            String err = task.getException() != null ? task.getException().getMessage() : "Registration failed.";
                            callback.onFailure(err);
                        }
                    });
        } else if ("google".equals(provider)) {
            String userID = FirebaseAuth.getInstance().getCurrentUser() != null ?
                    FirebaseAuth.getInstance().getCurrentUser().getUid() : null;

            if (userID != null) {
                HashMap<String, Object> userMap = new HashMap<>();
                userMap.put("userID", userID);
                userMap.put("email", email);
                userMap.put("provider", provider);
                userMap.put("googleID", credential);
                userMap.put("hasAccepted", false);

                root.child("users").child(userID).setValue(userMap)
                        .addOnSuccessListener(aVoid -> {
                            FirebaseAuth.getInstance().signOut();
                            callback.onSuccess();
                        })
                        .addOnFailureListener(e -> callback.onFailure(e.getMessage()));
            } else {
                callback.onFailure("Google authentication state not found.");
            }
        }
    }


    // Spin up new room for host with collision safeguard
    public void roomhost(String hostid, String activityType, room_creation_callback callback) {
        if (hostid == null || hostid.trim().isEmpty()) {
            if (callback != null) {
                callback.onFailure("Failed to create room: Invalid or missing Host User ID.");
            }
            return;
        }

        generateUniqueRoomAndSave(hostid, activityType, 0, callback);
    }

    private void generateUniqueRoomAndSave(String hostid, String activityType, int attemptCount, room_creation_callback callback) {
        if (attemptCount >= 10) {
            if (callback != null) {
                callback.onFailure("Unable to generate a unique room code. Please try again.");
            }
            return;
        }

        String roomCode = room_code_generation.generateRoomCode();
        if (roomCode == null || roomCode.trim().isEmpty()) {
            if (callback != null) {
                callback.onFailure("Failed to generate room code.");
            }
            return;
        }

        // Check if room code already exists in Firebase Database
        root.child("rooms").child(roomCode).addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (snapshot.exists()) {
                    String status = snapshot.child("Status").getValue(String.class);
                    Long timestamp = snapshot.child("timestamp").getValue(Long.class);

                    // If room exists and is still active / unexpired, retry generation
                    boolean isActive = "active".equalsIgnoreCase(status);
                    boolean isNotExpired = timestamp != null && (System.currentTimeMillis() - timestamp <= ROOM_LIFESPAN_MS);

                    if (isActive && isNotExpired) {
                        generateUniqueRoomAndSave(hostid, activityType, attemptCount + 1, callback);
                        return;
                    }
                }

                // Room code is available or old room expired -> Safe to create
                HashMap<String, Object> roomMap = new HashMap<>();
                roomMap.put("hostID", hostid);
                roomMap.put("roomCode", roomCode);
                roomMap.put("activityType", activityType);
                roomMap.put("Status", "active");
                roomMap.put("timestamp", System.currentTimeMillis());

                root.child("rooms").child(roomCode).setValue(roomMap)
                        .addOnSuccessListener(avoid -> {
                            if (callback != null) {
                                callback.onSuccess(roomCode, activityType);
                            }
                        })
                        .addOnFailureListener(e -> {
                            if (callback != null) {
                                callback.onFailure(e.getMessage());
                            }
                        });
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                if (callback != null) {
                    callback.onFailure("Database error: " + error.getMessage());
                }
            }
        });
    }

    // Default room lifespan: 24 hours (24 * 60 * 60 * 1000 ms)
    public static final long ROOM_LIFESPAN_MS = 24 * 60 * 60 * 1000L;

    // Pull room metadata once and check if active/expired
    public void roomDetails(String roomCode, room_creation_callback callback) {
        root.child("rooms").child(roomCode).addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (snapshot.exists()) {
                    String status = snapshot.child("Status").getValue(String.class);
                    Long timestamp = snapshot.child("timestamp").getValue(Long.class);

                    if (status != null && !"active".equalsIgnoreCase(status)) {
                        callback.onFailure("Room is no longer active.");
                        return;
                    }

                    if (timestamp != null && (System.currentTimeMillis() - timestamp > ROOM_LIFESPAN_MS)) {
                        root.child("rooms").child(roomCode).child("Status").setValue("expired");
                        callback.onFailure("Room code has expired.");
                        return;
                    }

                    String rCode = snapshot.child("roomCode").getValue(String.class);
                    String activityType = snapshot.child("activityType").getValue(String.class);
                    callback.onSuccess(rCode, activityType);
                } else {
                    callback.onFailure("Room not found.");
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                callback.onFailure(error.getMessage());
            }
        });
    }

    // Check code validity and lifespan before letting student enter
    public void roomJoin(String roomCode, room_creation_callback callback) {
        String upperCode = roomCode != null ? roomCode.toUpperCase().trim() : "";
        root.child("rooms").child(upperCode).addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                if (snapshot.exists()) {
                    String status = snapshot.child("Status").getValue(String.class);
                    Long timestamp = snapshot.child("timestamp").getValue(Long.class);

                    // Check if room status is active
                    if (status != null && !"active".equalsIgnoreCase(status)) {
                        callback.onFailure("This room session is no longer active.");
                        return;
                    }

                    // Check if room lifespan has expired
                    if (timestamp != null && (System.currentTimeMillis() - timestamp > ROOM_LIFESPAN_MS)) {
                        root.child("rooms").child(upperCode).child("Status").setValue("expired");
                        callback.onFailure("This room code has expired.");
                        return;
                    }

                    String rCode = snapshot.child("roomCode").getValue(String.class);
                    String activityType = snapshot.child("activityType").getValue(String.class);

                    if (activityType != null) {
                        callback.onSuccess(rCode, activityType);
                    } else {
                        callback.onFailure("Invalid activity configuration for this room.");
                    }
                } else {
                    callback.onFailure("Room does not exist.");
                }
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Log.e("FirebaseCon", "Database error while joining room: " + error.getMessage());
                callback.onFailure(error.getMessage());
            }
        });
    }

    // Method for host to manually close/end a room session
    public void closeRoom(String roomCode) {
        if (roomCode != null && !roomCode.isEmpty()) {
            root.child("rooms").child(roomCode).child("Status").setValue("closed");
        }
    }

    // --- QUIZZES ---

    // Save full quiz set
    public void saveQuiz(String roomCode, List<QuestionModel> quiz, room_creation_callback callback) {
        root.child("rooms").child(roomCode).child("quiz").setValue(quiz)
                .addOnSuccessListener(aVoid -> callback.onSuccess(roomCode, "quiz"))
                .addOnFailureListener(e -> callback.onFailure(e.getMessage()));
    }

    // Live sync questions to active participants
    public void quizListener(String roomCode, quiz_callback callback) {
        root.child("rooms").child(roomCode).child("quiz")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        List<QuestionModel> questionList = new ArrayList<>();
                        if (snapshot.exists()) {
                            for (DataSnapshot questionSnap : snapshot.getChildren()) {
                                QuestionModel question = questionSnap.getValue(QuestionModel.class);
                                if (question != null) {
                                    questionList.add(question);
                                }
                            }
                        }
                        callback.onQuizReceived(questionList);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // Record individual answer item
    public void quizResponse(String roomCode, String userID, int questionIndex, String answer, boolean isCorrect) {
        HashMap<String, Object> map = new HashMap<>();
        map.put("answer", answer);
        map.put("isCorrect", isCorrect);

        root.child("rooms")
                .child(roomCode)
                .child("quizResponses")
                .child(userID)
                .child(String.valueOf(questionIndex))
                .setValue(map);
    }

    // Save duration set by host
    public void saveQuizTimeLimit(String roomCode, int timeLimitSeconds) {
        root.child("rooms").child(roomCode).child("quizTimeLimit").setValue(timeLimitSeconds);
    }

    // Get duration limit (fallback to 30s)
    public void getQuizTimeLimit(String roomCode, quiz_time_limit_callback callback) {
        root.child("rooms").child(roomCode).child("quizTimeLimit")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        Integer value = snapshot.getValue(Integer.class);
                        callback.onTimeLimitReceived(value != null ? value : 30);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onTimeLimitReceived(30); // Default to 30s if not configured
                    }
                });
    }

    // --- OPEN QUESTIONS / ESSAYS ---

    // Save open-ended questions list
    public void saveOpenQuestions(String roomCode, List<String> questions, room_creation_callback callback) {
        root.child("rooms").child(roomCode).child("openQuestions").setValue(questions)
                .addOnSuccessListener(aVoid -> callback.onSuccess(roomCode, "question"))
                .addOnFailureListener(e -> callback.onFailure(e.getMessage()));
    }

    // Sync questions down to participants
    public void listenForOpenQuestions(String roomCode, polls_choices_callback callback) {
        root.child("rooms").child(roomCode).child("openQuestions")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        List<String> questionsList = new ArrayList<>();
                        if (snapshot.exists()) {
                            for (DataSnapshot qSnap : snapshot.getChildren()) {
                                String question = qSnap.getValue(String.class);
                                if (question != null) {
                                    questionsList.add(question);
                                }
                            }
                        }
                        callback.onChoicesReceived(questionsList);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // Save essay answers sent by a user
    public void submitOpenAnswers(String roomCode, String userID, List<String> answers) {
        HashMap<String, Object> answerMap = new HashMap<>();
        for (int i = 0; i < answers.size(); i++) {
            answerMap.put(String.valueOf(i), answers.get(i));
        }
        root.child("rooms").child(roomCode).child("openResponses").child(userID).setValue(answerMap);
    }

    // Fetch incoming responses live for host response room
    public void listenForOpenAnswers(String roomCode, open_answers_callback callback) {
        root.child("rooms").child(roomCode).child("openResponses")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        Map<String, List<String>> result = new HashMap<>();

                        if (snapshot.exists()) {
                            for (DataSnapshot userSnap : snapshot.getChildren()) {
                                String uId = userSnap.getKey();
                                List<String> userAnswers = new ArrayList<>();

                                for (DataSnapshot ansSnap : userSnap.getChildren()) {
                                    String ansText = ansSnap.getValue(String.class);
                                    if (ansText != null) {
                                        userAnswers.add(ansText);
                                    }
                                }

                                if (uId != null) {
                                    result.put(uId, userAnswers);
                                }
                            }
                        }

                        callback.onAnswersReceived(result);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    public void listenForQuizScores(String roomCode, quiz_score_callback callback) {
        root.child("rooms").child(roomCode).child("quizResponses")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        List<ParticipantScoreModel> scores = new ArrayList<>();

                        for (DataSnapshot userSnap : snapshot.getChildren()) {
                            String userID = userSnap.getKey();
                            int correct = 0;
                            int total = 0;

                            for (DataSnapshot questionSnap : userSnap.getChildren()) {
                                total++;
                                Boolean isCorrect = questionSnap.child("isCorrect").getValue(Boolean.class);
                                if (isCorrect != null && isCorrect) correct++;
                            }

                            scores.add(new ParticipantScoreModel(userID, correct, total));
                        }

                        scores.sort((a, b) -> b.getCorrectCount() - a.getCorrectCount());
                        callback.onScoresReceived(scores);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    public void getBibleVerses(bible_verses_callback callback) {

        root.child("bible")
                .addListenerForSingleValueEvent(new ValueEventListener() {

                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {

                        List<BibleverseModel> verses = new ArrayList<>();

                        if (snapshot.exists()) {

                            for (DataSnapshot verseSnapshot : snapshot.getChildren()) {

                                String reference =
                                        verseSnapshot.child("reference")
                                                .getValue(String.class);

                                String text =
                                        verseSnapshot.child("text")
                                                .getValue(String.class);

                                if (reference != null && text != null) {

                                    verses.add(
                                            new BibleverseModel(
                                                    reference,
                                                    text
                                            )
                                    );
                                }
                            }
                        }

                        callback.onVersesReceived(verses);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {

                        callback.onError(
                                error.getMessage()
                        );
                    }
                });
    }

    public void savedPresentation(String roomCode, List<SlideModel> slides, room_creation_callback callback) {
        root.child("rooms").child(roomCode).child("slides").setValue(slides)
                .addOnSuccessListener(aVoid -> callback.onSuccess(roomCode, "presentation"))
                .addOnFailureListener(aVoid -> callback.onFailure(aVoid.getMessage()));
    }

    public void Slidelistener(String roomCode, slides_callback callback) {
        root.child("rooms").child(roomCode).child("slides")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        List<SlideModel> slides = new ArrayList<>();
                        if(snapshot.exists()){
                            for(DataSnapshot slideSnap : snapshot.getChildren()){
                                SlideModel slide = slideSnap.getValue(SlideModel.class);
                                if(slide != null){
                                    slides.add(slide);
                                }
                            }
                            callback.onSlidesReceived(slides);
                        }
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // --- MANUAL & AI SLIDE MODULE HELPERS ---

    public void publishManualModule(String roomCode, int slideIndex, String type, String question, List<String> options) {
        publishManualModule(roomCode, slideIndex, type, question, options, -1);
    }

    public void publishManualModule(String roomCode, int slideIndex, String type, String question, List<String> options, int correctAnswerIndex) {
        ModuleModel module = new ModuleModel(type, question, options, correctAnswerIndex);

        root.child("rooms").child(roomCode)
                .child("slides").child(String.valueOf(slideIndex))
                .child("manual_modules").child(type)
                .setValue(module);

        setActiveModule(roomCode, type, "manual");
    }

    public void triggerAiModule(String roomCode, String type) {
        setActiveModule(roomCode, type, "ai");
    }

    public void setActiveModule(String roomCode, String type, String source) {
        HashMap<String, Object> activeMap = new HashMap<>();
        activeMap.put("type", type);
        activeMap.put("source", source);
        activeMap.put("timestamp", System.currentTimeMillis());

        root.child("rooms").child(roomCode).child("activeModule").setValue(activeMap);
    }

    public void clearActiveModule(String roomCode) {
        root.child("rooms").child(roomCode).child("activeModule").removeValue();
    }

    public void listenForActiveModule(String roomCode, active_module_callback callback) {
        root.child("rooms").child(roomCode).child("activeModule")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            String type = snapshot.child("type").getValue(String.class);
                            String source = snapshot.child("source").getValue(String.class);

                            if (type != null && source != null) {
                                callback.onModuleReceived(type, source);
                                return;
                            }
                        }
                        callback.onModuleCleared();
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    public void getSlideModuleData(String roomCode, int slideIndex, String type, String source, module_details_callback callback) {
        String nodePath = "ai".equalsIgnoreCase(source) ? "ai_modules" : "manual_modules";

        root.child("rooms").child(roomCode)
                .child("slides").child(String.valueOf(slideIndex))
                .child(nodePath).child(type)
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            ModuleModel model = snapshot.getValue(ModuleModel.class);
                            if (model != null) {
                                callback.onModuleLoaded(model);
                                return;
                            }
                        }
                        callback.onError("Module payload not found.");
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    public void submitSlideModuleResponse(String roomCode, int slideIndex, String moduleType, String userID, int optionIndex, String answerValue) {
        String responseId = root.child("rooms").child(roomCode)
                .child("slides").child(String.valueOf(slideIndex))
                .child("responses").child(moduleType).push().getKey();

        if (responseId != null) {
            Map<String, Object> respMap = new HashMap<>();
            respMap.put("userID", userID);
            respMap.put("optionIndex", optionIndex);
            respMap.put("value", answerValue);
            respMap.put("timestamp", System.currentTimeMillis());

            root.child("rooms").child(roomCode)
                    .child("slides").child(String.valueOf(slideIndex))
                    .child("responses").child(moduleType)
                    .child(responseId).setValue(respMap);
        }
    }

    public void listenForCurrentSlide(String roomCode, current_slide_callback callback) {
        root.child("rooms").child(roomCode).child("currentSlideIndex")
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        Integer index = snapshot.getValue(Integer.class);
                        callback.onSlideIndexChanged(index != null ? index : 0);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {}
                });
    }

    public void checkUserSlideResponse(String roomCode, int slideIndex, String moduleType, String userID, check_response_callback callback) {
        root.child("rooms").child(roomCode)
                .child("slides").child(String.valueOf(slideIndex))
                .child("responses").child(moduleType)
                .orderByChild("userID").equalTo(userID)
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        callback.onResponseExists(snapshot.exists());
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onResponseExists(false);
                    }
                });
    }

    // --- NEWLY ADDED FOR ROOT-LEVEL POLLQUESTIONS RETRIEVAL ---

    public void triggerPollQuestion(String roomCode, int questionIndex) {
        setActiveModule(roomCode, "poll", "manual");
    }

    public void getPollQuestionData(String roomCode, int slideIndex, module_details_callback callback) {
        root.child("rooms").child(roomCode)
                .child("pollQuestions").child(String.valueOf(slideIndex))
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            ModuleModel model = snapshot.getValue(ModuleModel.class);
                            if (model != null) {
                                callback.onModuleLoaded(model);
                                return;
                            }
                        }
                        callback.onError("Poll question not found at index " + slideIndex);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // ==========================================
    // --- DEDICATED AI MODULES (NEW ADDITIONS) ---
    // ==========================================

    public interface ai_poll_callback {
        void onPollLoaded(AiPollModel poll);
        void onError(String message);
    }

    public interface ai_quiz_callback {
        void onQuizLoaded(AiQuizModel quiz);
        void onError(String message);
    }

    public interface ai_open_callback {
        void onQuestionLoaded(AiOpenQuestionModel question);
        void onError(String message);
    }

    // 1. AI Poll
    public void publishAiPoll(String roomCode, int slideIndex, AiPollModel poll) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_poll").setValue(poll);

        setActiveModule(roomCode, "ai_poll", "ai");
    }

    public void getAiPollData(String roomCode, int slideIndex, ai_poll_callback callback) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_poll")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            AiPollModel model = snapshot.getValue(AiPollModel.class);
                            if (model != null) {
                                callback.onPollLoaded(model);
                                return;
                            }
                        }
                        callback.onError("AI Poll data not found.");
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // 2. AI Quiz
    public void publishAiQuiz(String roomCode, int slideIndex, AiQuizModel quiz) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_quiz").setValue(quiz);

        setActiveModule(roomCode, "ai_quiz", "ai");
    }

    public void getAiQuizData(String roomCode, int slideIndex, ai_quiz_callback callback) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_quiz")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            AiQuizModel model = snapshot.getValue(AiQuizModel.class);
                            if (model != null) {
                                callback.onQuizLoaded(model);
                                return;
                            }
                        }
                        callback.onError("AI Quiz data not found.");
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // 3. AI Open Question
    public void publishAiOpenQuestion(String roomCode, int slideIndex, AiOpenQuestionModel openQuestion) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_open").setValue(openQuestion);

        setActiveModule(roomCode, "ai_open", "ai");
    }

    public void getAiOpenQuestionData(String roomCode, int slideIndex, ai_open_callback callback) {
        root.child("rooms").child(roomCode)
                .child("ai_modules").child(String.valueOf(slideIndex))
                .child("ai_open")
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (snapshot.exists()) {
                            AiOpenQuestionModel model = snapshot.getValue(AiOpenQuestionModel.class);
                            if (model != null) {
                                callback.onQuestionLoaded(model);
                                return;
                            }
                        }
                        callback.onError("AI Open Question data not found.");
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        callback.onError(error.getMessage());
                    }
                });
    }

    // 4. Submit AI Responses to a dedicated node
    public void submitAiResponse(String roomCode, int slideIndex, String aiType, String userID, Object answer) {
        String respId = root.child("rooms").child(roomCode)
                .child("ai_responses")
                .child(String.valueOf(slideIndex))
                .child(aiType).push().getKey();

        if (respId != null) {
            Map<String, Object> respMap = new HashMap<>();
            respMap.put("userID", userID);
            respMap.put("answer", answer);
            respMap.put("timestamp", System.currentTimeMillis());

            root.child("rooms").child(roomCode)
                    .child("ai_responses")
                    .child(String.valueOf(slideIndex))
                    .child(aiType)
                    .child(respId).setValue(respMap);
        }
    }

}