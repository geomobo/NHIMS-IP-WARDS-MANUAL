package com.example.capstone;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class loading_activity extends AppCompatActivity {

    private final String TAG = "LoadingActivity";

    private LinearLayout stepsContainer;
    private ProgressBar progressBar;
    private TextView tvProgressPercent;

    private Gemini_services gemini;
    private FirebaseCon firebaseCon;
    private session_manager session;

    private List<LoadingStep> dynamicSteps = new ArrayList<>();
    private int currentProgress = 0;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean isFinished = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.loading_activity);

        getWindow().getDecorView().post(() -> ActionBarUtils.hide(loading_activity.this));
        stepsContainer = findViewById(R.id.stepsContainer);
        progressBar = findViewById(R.id.progressBar);
        tvProgressPercent = findViewById(R.id.tvProgressPercent);

        gemini = new Gemini_services(this);
        firebaseCon = new FirebaseCon();
        session = new session_manager(this);

        String reference = getIntent().getStringExtra("Reference");
        String verseText = getIntent().getStringExtra("Verse");
        String prompt = getIntent().getStringExtra("Prompt");
        boolean hasPolls = getIntent().getBooleanExtra("HasPolls", false);
        boolean hasQuiz = getIntent().getBooleanExtra("HasQuiz", false);
        boolean hasOpenEnded = getIntent().getBooleanExtra("HasOpenEnded", false);
        String engagementSummary = getIntent().getStringExtra("Engagements");

        buildDynamicSteps(hasPolls, hasQuiz, hasOpenEnded);
        startProgressAnimation();
        startGeneration(reference, verseText, prompt, engagementSummary, hasPolls, hasQuiz, hasOpenEnded);
    }

    private void buildDynamicSteps(boolean hasPolls, boolean hasQuiz, boolean hasOpenEnded) {
        List<String> stepTitles = new ArrayList<>();
        stepTitles.add("Analyzing selected verse");
        stepTitles.add("Creating presentation outline");

        if (hasPolls) stepTitles.add("Creating Polls");
        if (hasQuiz) stepTitles.add("Creating Quiz");
        if (hasOpenEnded) stepTitles.add("Creating Open Ended Question");

        stepsContainer.removeAllViews();
        dynamicSteps.clear();

        for (int i = 0; i < stepTitles.size(); i++) {
            String title = stepTitles.get(i);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setLayoutParams(new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT));

            ImageView icon = new ImageView(this);
            LinearLayout.LayoutParams iconParams = new LinearLayout.LayoutParams(dpToPx(20), dpToPx(20));
            icon.setLayoutParams(iconParams);
            icon.setImageResource(R.drawable.ic_circle_outline);

            TextView label = new TextView(this);
            LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT);
            labelParams.setMargins(dpToPx(12), 0, 0, 0);
            label.setLayoutParams(labelParams);
            label.setText(title);
            label.setTextSize(14);
            label.setTextColor(Color.parseColor("#888888"));

            row.addView(icon);
            row.addView(label);
            stepsContainer.addView(row);

            dynamicSteps.add(new LoadingStep(title, icon, label));

            if (i < stepTitles.size() - 1) {
                View line = new View(this);
                LinearLayout.LayoutParams lineParams = new LinearLayout.LayoutParams(dpToPx(1.5f), dpToPx(16));
                lineParams.setMargins(dpToPx(9), dpToPx(2), 0, dpToPx(2));
                line.setLayoutParams(lineParams);
                line.setBackgroundColor(Color.parseColor("#E0E0E0"));
                stepsContainer.addView(line);
            }
        }
    }

    private void startProgressAnimation() {
        new Thread(() -> {
            while (currentProgress < 90 && !isFinished) {
                currentProgress += 2;
                handler.post(() -> updateUIProgress(currentProgress));
                try {
                    Thread.sleep(300);
                } catch (InterruptedException e) {
                    e.printStackTrace();
                }
            }
        }).start();
    }

    private void updateUIProgress(int progress) {
        progressBar.setProgress(progress);
        tvProgressPercent.setText("Generating... " + progress + "%");

        int totalSteps = dynamicSteps.size();
        if (totalSteps == 0) return;

        int activeStepIndex = (progress * totalSteps) / 100;

        for (int i = 0; i < totalSteps; i++) {
            LoadingStep step = dynamicSteps.get(i);
            if (i <= activeStepIndex) {
                step.getIconView().setImageResource(R.drawable.ic_check_circle_green);
                step.getTextView().setTextColor(Color.BLACK);
                step.getTextView().setTypeface(null, Typeface.BOLD);
            }
        }
    }

    private void startGeneration(String reference, String verseText, String prompt, String engagementSummary,
                                 boolean hasPolls, boolean hasQuiz, boolean hasOpenEnded) {

        StringBuilder promptBuilder = new StringBuilder();
        promptBuilder.append("Act as an interactive presentation generator. Analyze this verse:\n");
        promptBuilder.append("Reference: ").append(reference).append(" - \"").append(verseText).append("\"\n");

        if (prompt != null && !prompt.isEmpty()) {
            promptBuilder.append("User Guidance: ").append(prompt).append("\n");
        }

        promptBuilder.append("Selected Engagement Features to Include: ").append(engagementSummary).append("\n\n");

        promptBuilder.append("Requirements:\n");
        promptBuilder.append("1. Generate a presentation with EXACTLY 12 distinct slides.\n");
        promptBuilder.append("2. SEPARATE SLIDES ONLY: Interactive modules (polls, quizzes, reflections) MUST be their own DEDICATED slides. DO NOT put an interactive module on a slide that has general text content. A slide is either 'Content-only' or 'Interactive-only'.\n");
        promptBuilder.append("3. For any Interactive slide: You MUST set the 'content' field to an empty string \"\". You may use the 'title' field to name the activity (e.g., \"Interactive Poll\").\n");
        promptBuilder.append("4. Each slide object must have: 'slideNumber', 'title', 'content', and 'ai_modules'.\n");
        
        if (hasPolls) {
            promptBuilder.append("5. For a Poll slide: 'content' must be \"\", and 'ai_modules' must have a 'poll' object with 'question' and 'options'.\n");
        }
        if (hasQuiz) {
            promptBuilder.append("6. For a Quiz slide: 'content' must be \"\", and 'ai_modules' must have a 'quiz' object with 'question' (String), 'options' (Array of 4 Strings), and 'correctAnswerIndex' (Integer 0, 1, 2, or 3 representing the 0-based index of the correct option).\n");
        }
        if (hasOpenEnded) {
            promptBuilder.append("7. For a Reflection slide: 'content' must be \"\", and 'ai_modules' must have an 'open_question' object containing the question string.\n");
        }

        promptBuilder.append("\nStrict JSON structure example:\n")
                .append("{\n")
                .append("  \"slides\": [\n")
                .append("    {\"slideNumber\": 1, \"title\": \"Introduction\", \"content\": \"Welcome to our study...\", \"ai_modules\": {} },\n")
                .append("    {\"slideNumber\": 2, \"title\": \"Bible Quiz\", \"content\": \"\", \"ai_modules\": { \"quiz\": { \"question\": \"What source gives us spiritual strength?\", \"options\": [\"Our own willpower\", \"God's Grace\", \"Wealth\", \"Luck\"], \"correctAnswerIndex\": 1 } } }\n")
                .append("  ]\n")
                .append("}\n");
        promptBuilder.append("Return ONLY valid JSON.");

        gemini.askGemini(promptBuilder.toString(), new Gemini_services.gemini_callback() {
            @Override
            public void onSuccess(String response) {
                runOnUiThread(() -> {
                    isFinished = true;
                    updateUIProgress(100);
                    parseAndSave(response);
                });
            }

            @Override
            public void onFailure(String message) {
                runOnUiThread(() -> {
                    Log.w(TAG, "AI Error: " + message + ". Triggering template fallback.");
                    Toast.makeText(loading_activity.this, "AI Quota reached. Generating high-quality template...", Toast.LENGTH_LONG).show();
                    generateFallbackTemplate(reference, verseText, hasPolls, hasQuiz, hasOpenEnded);
                });
            }
        });
    }

    private void generateFallbackTemplate(String reference, String verseText, boolean hasPolls, boolean hasQuiz, boolean hasOpenEnded) {
        List<SlideModel> fallbackSlides = new ArrayList<>();
        
        // 1. Detect Theme
        String theme = "Growth";
        String lowerVerse = verseText.toLowerCase();
        if (lowerVerse.contains("faith") || lowerVerse.contains("believe")) theme = "Faith";
        else if (lowerVerse.contains("love") || lowerVerse.contains("heart")) theme = "Love";
        else if (lowerVerse.contains("trial") || lowerVerse.contains("test") || lowerVerse.contains("suffering")) theme = "Perseverance";
        else if (lowerVerse.contains("wisdom") || lowerVerse.contains("know") || lowerVerse.contains("understand")) theme = "Wisdom";
        else if (lowerVerse.contains("hope") || lowerVerse.contains("future") || lowerVerse.contains("strength")) theme = "Hope";

        // Slide 1: Welcome
        fallbackSlides.add(new SlideModel(1, "Study on " + theme, "Welcome to our interactive exploration of " + reference + ". Today we examine the biblical foundation of " + theme.toLowerCase() + " in the life of a believer."));
        
        // Slide 2: The Word
        fallbackSlides.add(new SlideModel(2, "The Scripture", "\"" + verseText + "\" — " + reference));
        
        // Slide 3: Context
        fallbackSlides.add(new SlideModel(3, "Understanding " + theme, "The context of this passage shows us that " + theme.toLowerCase() + " is not just a feeling, but a spiritual discipline that produces fruit in our character."));
        
        // Slide 4: Key Takeaway
        fallbackSlides.add(new SlideModel(4, "Core Message", "The central theme here is that through " + theme.toLowerCase() + ", we are invited to see our circumstances through God's perspective rather than our own."));

        // Slide 5: Interactive - Open Ended
        if (hasOpenEnded) {
            SlideModel s = new SlideModel(5, "Reflection Question", "");
            Map<String, Object> mod = new HashMap<>();
            mod.put("open_question", "How has your understanding of " + theme.toLowerCase() + " changed after reading this specific verse?");
            s.setAi_modules(mod);
            fallbackSlides.add(s);
        } else {
            fallbackSlides.add(new SlideModel(5, "Deep Reflection", "Take a moment to consider how " + theme.toLowerCase() + " has played a role in your spiritual journey this past month."));
        }

        // Slide 6: Life Application
        fallbackSlides.add(new SlideModel(6, "Daily Application", "God's word is a call to action. How can you practically apply this lesson on " + theme.toLowerCase() + " tomorrow morning?"));

        // Slide 7: Interactive - Poll
        if (hasPolls) {
            SlideModel s = new SlideModel(7, "Community Poll", "");
            Map<String, Object> mod = new HashMap<>();
            Map<String, Object> poll = new HashMap<>();
            poll.put("question", "In which area of your life is it hardest to maintain " + theme.toLowerCase() + "?");
            List<String> opts = new ArrayList<>();
            opts.add("Work or School");
            opts.add("Family Relationships");
            opts.add("Personal Health");
            opts.add("Spiritual Doubts");
            poll.put("options", opts);
            mod.put("poll", poll);
            s.setAi_modules(mod);
            fallbackSlides.add(s);
        }

        // Slide 8: Interactive - Quiz
        if (hasQuiz) {
            SlideModel s = new SlideModel(8, "Knowledge Check", "");
            Map<String, Object> mod = new HashMap<>();
            Map<String, Object> quiz = new HashMap<>();
            quiz.put("question", "According to the themes in " + reference + ", what is the primary source of our " + theme.toLowerCase() + "?");
            List<String> opts = new ArrayList<>();
            opts.add("Our own willpower");
            opts.add("The grace and truth of God");
            opts.add("Worldly success");
            opts.add("Avoiding all problems");
            quiz.put("options", opts);
            quiz.put("correctAnswerIndex", 1);
            mod.put("quiz", quiz);
            s.setAi_modules(mod);
            fallbackSlides.add(s);
        }

        // Final Slides
        fallbackSlides.add(new SlideModel(9, "Final Encouragement", "Keep " + theme.toLowerCase() + " at the center of your heart. Remember that you are part of a community that walks this path with you."));
        fallbackSlides.add(new SlideModel(10, "Closing Prayer", "Father, thank You for the truth of " + reference + ". Strengthen our " + theme.toLowerCase() + " and guide our steps as we seek to honor You. Amen."));

        // Save and finish
        isFinished = true;
        updateUIProgress(100);
        saveToFirebase(fallbackSlides);
    }

    private void parseAndSave(String rawJson) {
        try {
            String cleanJson = rawJson.trim();
            if (cleanJson.startsWith("```json")) cleanJson = cleanJson.substring(7);
            if (cleanJson.endsWith("```")) cleanJson = cleanJson.substring(0, cleanJson.length() - 3);
            
            int firstBrace = cleanJson.indexOf("{");
            int lastBrace = cleanJson.lastIndexOf("}");
            if (firstBrace != -1 && lastBrace != -1 && lastBrace > firstBrace) {
                cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
            }

            JSONObject jsonObject = new JSONObject(cleanJson);
            JSONArray slidesArray = jsonObject.getJSONArray("slides");
            List<SlideModel> slidesList = new ArrayList<>();

            for (int i = 0; i < slidesArray.length(); i++) {
                JSONObject slideObj = slidesArray.getJSONObject(i);
                SlideModel slide = new SlideModel(
                        slideObj.optInt("slideNumber", i + 1),
                        slideObj.optString("title", ""),
                        slideObj.optString("content", "")
                );

                if (slideObj.has("ai_modules")) {
                    JSONObject aiMods = slideObj.getJSONObject("ai_modules");
                    Map<String, Object> aiMap = parseJsonObjectToMap(aiMods);
                    slide.setAi_modules(aiMap);
                }
                slidesList.add(slide);
            }

            saveToFirebase(slidesList);

        } catch (Exception e) {
            Log.e(TAG, "Parsing Error", e);
            Toast.makeText(this, "Failed to parse AI response", Toast.LENGTH_SHORT).show();
            finish();
        }
    }

    private void saveToFirebase(List<SlideModel> slides) {
        String currentUser = session.getUserID();
        if (currentUser == null) currentUser = "Anonymous";

        firebaseCon.roomhost(currentUser, "presentation", new FirebaseCon.room_creation_callback() {
            @Override
            public void onSuccess(String roomCode, String activityType) {
                firebaseCon.savedPresentation(roomCode, slides, new FirebaseCon.room_creation_callback() {
                    @Override
                    public void onSuccess(String code, String type) {
                        Intent intent = new Intent(loading_activity.this, host_presentation.class);
                        intent.putExtra("ROOM_CODE", code);
                        startActivity(intent);
                        finish();
                    }

                    @Override
                    public void onFailure(String message) {
                        Toast.makeText(loading_activity.this, "Save Failed", Toast.LENGTH_SHORT).show();
                        finish();
                    }
                });
            }

            @Override
            public void onFailure(String message) {
                Toast.makeText(loading_activity.this, "Creation Failed", Toast.LENGTH_SHORT).show();
                finish();
            }
        });
    }

    private Map<String, Object> parseJsonObjectToMap(JSONObject obj) throws JSONException {
        Map<String, Object> map = new HashMap<>();
        java.util.Iterator<String> keys = obj.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            Object val = obj.get(key);
            if (val instanceof JSONObject) val = parseJsonObjectToMap((JSONObject) val);
            else if (val instanceof JSONArray) val = parseJsonArrayToList((JSONArray) val);
            map.put(key, val);
        }
        return map;
    }

    private List<Object> parseJsonArrayToList(JSONArray arr) throws JSONException {
        List<Object> list = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            Object val = arr.get(i);
            if (val instanceof JSONObject) val = parseJsonObjectToMap((JSONObject) val);
            else if (val instanceof JSONArray) val = parseJsonArrayToList((JSONArray) val);
            list.add(val);
        }
        return list;
    }

    private int dpToPx(float dp) {
        return (int) (dp * getResources().getDisplayMetrics().density + 0.5f);
    }
}
