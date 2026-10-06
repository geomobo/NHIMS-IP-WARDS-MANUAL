package com.example.capstone;

import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.ValueEventListener;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class response_activity extends AppCompatActivity {

    private TextView roomTitle, roomCodeText, responseCountText;
    private LinearLayout responseContainer;
    private String roomCode;
    private String activityType;
    private FirebaseCon firebaseCon;

    // Cache names so they don't reset to "Loading..." on every update
    private final Map<String, String> nameCache = new HashMap<>();

    private final Map<String, UserGroup> userGroups = new HashMap<>();

    private static class UserGroup {
        String displayName;
        boolean isHost;
        int quizTotalCount = 0;
        int quizCorrectCount = 0;
        List<String> answers = new ArrayList<>();
        TextView headerView;
        LinearLayout detailContainer;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.response_room_activity);

        getWindow().getDecorView().post(() -> ActionBarUtils.hide(this));

        firebaseCon = new FirebaseCon();
        roomCode = getIntent().getStringExtra("roomCode");
        activityType = getIntent().getStringExtra("activityType");

        roomTitle = findViewById(R.id.roomTitle);
        roomCodeText = findViewById(R.id.roomCodeText);
        responseCountText = findViewById(R.id.responseCountText);
        responseContainer = findViewById(R.id.responseContainer);

        if (roomCode == null || roomCode.isEmpty()) {
            finish();
            return;
        }

        if (roomCodeText != null) roomCodeText.setText(roomCode.toUpperCase());
        if (roomTitle != null) roomTitle.setText("Grouped Responses");
        
        Nav_handler.nav(this, "history");

        attachListenerForActivityType();
    }

    private void attachListenerForActivityType() {
        // We listen to the whole room node to catch different response paths
        firebaseCon.getRootRef().child("rooms").child(roomCode.toUpperCase())
                .addValueEventListener(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        processAllRoomData(snapshot);
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        Toast.makeText(response_activity.this, "Error: " + error.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private void processAllRoomData(DataSnapshot roomSnap) {
        if (responseContainer == null) return;
        responseContainer.removeAllViews();
        userGroups.clear();

        int totalCount = 0;

        // 0. Include all registered participants who joined the room
        if (roomSnap.hasChild("participants")) {
            DataSnapshot pSnap = roomSnap.child("participants");
            for (DataSnapshot userSnap : pSnap.getChildren()) {
                String uid = userSnap.getKey();
                String name = userSnap.child("name").getValue(String.class);
                if (uid != null && !userGroups.containsKey(uid)) {
                    UserGroup group = new UserGroup();
                    group.displayName = name != null ? name : "User (" + (uid.length() > 6 ? uid.substring(0, 6) : uid) + ")";
                    userGroups.put(uid, group);
                }
            }
        }

        // 1. Check "presentation" style responses (grouped by slide)
        if (roomSnap.hasChild("responses")) {
            DataSnapshot respSnap = roomSnap.child("responses");
            for (DataSnapshot slideNode : respSnap.getChildren()) {
                String key = slideNode.getKey();
                if (key != null && key.matches("\\d+")) { // Numeric slide index
                    int slideNum = Integer.parseInt(key) + 1;
                    for (DataSnapshot userResp : slideNode.getChildren()) {
                        totalCount++;
                        addUserResponse(userResp.getKey(), userResp, "Slide " + slideNum);
                    }
                } else { // Flat response (e.g. Polls)
                    totalCount++;
                    String uid = slideNode.child("userID").getValue(String.class);
                    if (uid == null) uid = slideNode.getKey();
                    addUserResponse(uid, slideNode, "Response");
                }
            }
        }

        // 2. Check "quiz" style responses
        if (roomSnap.hasChild("quizResponses")) {
            DataSnapshot quizSnap = roomSnap.child("quizResponses");
            for (DataSnapshot userNode : quizSnap.getChildren()) {
                String uid = userNode.getKey();
                for (DataSnapshot qNode : userNode.getChildren()) {
                    totalCount++;
                    addUserResponse(uid, qNode, "Quiz Q" + (Integer.parseInt(qNode.getKey()) + 1));
                }
            }
        }

        // 3. Check "open" question responses
        if (roomSnap.hasChild("openResponses")) {
            DataSnapshot openSnap = roomSnap.child("openResponses");
            for (DataSnapshot userNode : openSnap.getChildren()) {
                String uid = userNode.getKey();
                for (DataSnapshot qNode : userNode.getChildren()) {
                    totalCount++;
                    addUserResponse(uid, qNode, "Reflection Q" + (Integer.parseInt(qNode.getKey()) + 1));
                }
            }
        }

        if (responseCountText != null) {
            responseCountText.setText(totalCount + " Total Answers Recorded");
        }

        // Render Collapsible Cards
        for (Map.Entry<String, UserGroup> entry : userGroups.entrySet()) {
            renderUserCard(entry.getKey(), entry.getValue());
        }

        if (totalCount == 0) showEmptyStateMessage();
    }

    private void addUserResponse(String userId, DataSnapshot data, String context) {
        if (userId == null) return;

        String answer = data.child("answer").getValue(String.class);
        if (answer == null) {
            Object val = data.getValue();
            answer = (val instanceof String) ? (String) val : (val != null ? val.toString() : "No answer");
        }

        Boolean isHost = data.child("isHost").getValue(Boolean.class);
        if (isHost == null && userId.startsWith("HOST_")) isHost = true;

        String type = data.child("type").getValue(String.class);
        Boolean isCorrect = data.child("isCorrect").getValue(Boolean.class);

        if (!userGroups.containsKey(userId)) {
            UserGroup newGroup = new UserGroup();
            newGroup.isHost = (isHost != null && isHost);
            
            if (newGroup.isHost) {
                newGroup.displayName = "HOST (You)";
            } else if (nameCache.containsKey(userId)) {
                newGroup.displayName = nameCache.get(userId);
            } else {
                newGroup.displayName = "Loading...";
                fetchUserName(userId);
            }
            
            userGroups.put(userId, newGroup);
        }

        UserGroup group = userGroups.get(userId);
        if (group == null) return;

        String answerStatus = "";
        if ("quiz".equals(type) || isCorrect != null) {
            group.quizTotalCount++;
            if (isCorrect != null && isCorrect) {
                group.quizCorrectCount++;
                answerStatus = "  [✓ Correct (+1 Pt)]";
            } else {
                answerStatus = "  [✗ Incorrect]";
            }
        }

        group.answers.add(context + ": " + answer + answerStatus);
    }

    private void fetchUserName(String userId) {
        firebaseCon.getRootRef().child("users").child(userId)
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        String name = snapshot.child("username").getValue(String.class);
                        if (name == null) name = snapshot.child("email").getValue(String.class);
                        
                        if (name == null) {
                            name = "User (" + (userId.length() > 6 ? userId.substring(0, 6) : userId) + ")";
                        }

                        nameCache.put(userId, name);

                        UserGroup group = userGroups.get(userId);
                        if (group != null) {
                            group.displayName = name;
                            if (group.headerView != null) group.headerView.setText(name);
                        }
                    }
                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {}
                });
    }

    private void renderUserCard(String userId, UserGroup group) {
        LinearLayout card = buildCardShell();
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
        
        TextView tvName = buildHeader(group.displayName);
        if (group.isHost) tvName.setTextColor(0xFF1B602A);
        group.headerView = tvName;
        
        TextView tvCount = new TextView(this);
        tvCount.setText("(" + group.answers.size() + ")");
        tvCount.setTextColor(0xFF888888);
        tvCount.setPadding(12, 0, 0, 0);

        headerRow.addView(tvName);
        headerRow.addView(tvCount);

        if (group.quizTotalCount > 0) {
            TextView tvScore = new TextView(this);
            tvScore.setText("🏆 Score: " + group.quizCorrectCount + "/" + group.quizTotalCount);
            tvScore.setTextColor(group.quizCorrectCount > 0 ? 0xFF166534 : 0xFF991B1B);
            tvScore.setTypeface(null, android.graphics.Typeface.BOLD);
            tvScore.setTextSize(14);

            LinearLayout.LayoutParams lpScore = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lpScore.setMargins(dpToPx(16), 0, 0, 0);
            tvScore.setLayoutParams(lpScore);

            headerRow.addView(tvScore);
        }

        card.addView(headerRow);

        LinearLayout detailContainer = new LinearLayout(this);
        detailContainer.setOrientation(LinearLayout.VERTICAL);
        detailContainer.setPadding(0, dpToPx(12), 0, 0);
        detailContainer.setVisibility(View.GONE);
        group.detailContainer = detailContainer;

        for (String ans : group.answers) {
            detailContainer.addView(buildAnswerLine("• " + ans));
        }

        card.addView(detailContainer);
        card.setOnClickListener(v -> {
            boolean isVisible = detailContainer.getVisibility() == View.VISIBLE;
            detailContainer.setVisibility(isVisible ? View.GONE : View.VISIBLE);
        });

        responseContainer.addView(card);
    }

    private LinearLayout buildCardShell() {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dpToPx(16), dpToPx(16), dpToPx(16), dpToPx(16));
        card.setBackgroundResource(R.drawable.choice_default_bg);
        card.setElevation(dpToPx(2));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dpToPx(12));
        card.setLayoutParams(lp);
        return card;
    }

    private TextView buildHeader(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(0xFF333333);
        tv.setTextSize(17);
        tv.setTypeface(null, android.graphics.Typeface.BOLD);
        return tv;
    }

    private TextView buildAnswerLine(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(0xFF666666);
        tv.setTextSize(14);
        tv.setPadding(0, 4, 0, 4);
        return tv;
    }

    private void showEmptyStateMessage() {
        TextView tv = new TextView(this);
        tv.setText("No responses recorded yet.");
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(0, 100, 0, 0);
        responseContainer.addView(tv);
    }

    private int dpToPx(int dp) {
        return (int) (dp * getResources().getDisplayMetrics().density + 0.5f);
    }
}