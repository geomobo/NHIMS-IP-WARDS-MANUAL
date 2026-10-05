package com.example.capstone;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class Gemini_services {

    public interface gemini_callback {
        void onSuccess(String response);
        void onFailure(String message);
    }

    private static final String GEMINI_API_KEY = BuildConfig.GEMINI_API_KEY;
    private static final String MODEL = "gemini-3.5-flash";
    private static final String API_URL = "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent";

    // Daily rate limit per user (3 requests per day on free tier)
    public static final int MAX_DAILY_REQUESTS = 3;

    private final Context context;
    private final OkHttpClient client;
    private final Handler mainHandler;

    public Gemini_services(Context context) {
        this.context = context;
        this.client = new OkHttpClient.Builder()
                .connectTimeout(60, TimeUnit.SECONDS)
                .writeTimeout(60, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .build();
        this.mainHandler = new Handler(Looper.getMainLooper());

        if (BuildConfig.DEBUG) {
            Log.d("GEMINI_INIT", "Model: " + MODEL);
        }
    }

    public void askGemini(String promptText, gemini_callback callback) {
        if (GEMINI_API_KEY == null || GEMINI_API_KEY.isEmpty() ||
                GEMINI_API_KEY.equals("YOUR_ACTUAL_GEMINI_API_KEY_HERE") ||
                GEMINI_API_KEY.startsWith("YOUR_")) {
            Log.e("GEMINI", "Invalid API Key");
            mainHandler.post(() -> callback.onFailure("INVALID_API_KEY"));
            return;
        }

        // Enforce user rate limit check before executing API call
        checkUsageAndExecute(promptText, callback);
    }

    private void checkUsageAndExecute(String promptText, gemini_callback callback) {
        session_manager sm = new session_manager(context);
        String currentUserId = sm.getUserID();

        if (currentUserId == null && FirebaseAuth.getInstance().getCurrentUser() != null) {
            currentUserId = FirebaseAuth.getInstance().getCurrentUser().getUid();
        }

        if (currentUserId == null) {
            mainHandler.post(() -> callback.onFailure("GEMINI_LIMIT_REACHED: Please sign in to use AI features."));
            return;
        }

        final String userId = currentUserId;
        String todayDate = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        DatabaseReference usageRef = FirebaseDatabase
                .getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app")
                .getReference("users").child(userId).child("geminiUsage");

        usageRef.addListenerForSingleValueEvent(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                String lastDate = snapshot.child("lastDate").getValue(String.class);
                Integer currentCount = snapshot.child("count").getValue(Integer.class);

                int count = 0;
                if (todayDate.equals(lastDate) && currentCount != null) {
                    count = currentCount;
                }

                if (count >= MAX_DAILY_REQUESTS) {
                    Log.w("GEMINI_LIMIT", "User " + userId + " reached daily Gemini limit (" + count + "/" + MAX_DAILY_REQUESTS + ")");
                    mainHandler.post(() -> callback.onFailure("GEMINI_LIMIT_REACHED: Daily limit of " + MAX_DAILY_REQUESTS + " AI generations reached. Please try again tomorrow."));
                    return;
                }

                // Increment usage counter in database
                int newCount = count + 1;
                HashMap<String, Object> updateMap = new HashMap<>();
                updateMap.put("count", newCount);
                updateMap.put("lastDate", todayDate);

                usageRef.setValue(updateMap).addOnSuccessListener(aVoid -> {
                    executeGeminiApiCall(promptText, callback);
                }).addOnFailureListener(e -> {
                    Log.e("GEMINI_LIMIT", "Failed to update usage count: " + e.getMessage());
                    executeGeminiApiCall(promptText, callback);
                });
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Log.e("GEMINI_LIMIT", "Database error checking limit: " + error.getMessage());
                executeGeminiApiCall(promptText, callback);
            }
        });
    }

    private void executeGeminiApiCall(String promptText, gemini_callback callback) {
        new Thread(() -> {
            try {
                JSONObject jsonPayload = new JSONObject();
                JSONArray contents = new JSONArray();
                JSONObject contentObj = new JSONObject();
                JSONArray parts = new JSONArray();
                JSONObject partObj = new JSONObject();

                partObj.put("text", promptText);
                parts.put(partObj);
                contentObj.put("parts", parts);
                contents.put(contentObj);
                jsonPayload.put("contents", contents);

                Log.d("GEMINI_REQ", "Sending request to: " + API_URL);

                RequestBody body = RequestBody.create(
                        jsonPayload.toString(),
                        MediaType.parse("application/json; charset=utf-8")
                );

                Request request = new Request.Builder()
                        .url(API_URL)
                        .addHeader("x-goog-api-key", GEMINI_API_KEY)
                        .addHeader("Content-Type", "application/json")
                        .post(body)
                        .build();

                Response response = client.newCall(request).execute();

                Log.d("GEMINI_RESP", "Response Code: " + response.code());

                if (response.isSuccessful() && response.body() != null) {
                    String responseString = response.body().string();
                    if (BuildConfig.DEBUG) {
                        Log.d("GEMINI_RESP", "Content received successfully.");
                    }

                    try {
                        JSONObject jsonResponse = new JSONObject(responseString);

                        if (jsonResponse.has("error")) {
                            JSONObject error = jsonResponse.getJSONObject("error");
                            String errorMessage = error.getString("message");
                            Log.e("GEMINI_RESP", "API Error: " + errorMessage);
                            mainHandler.post(() -> callback.onFailure("API_ERROR: " + errorMessage));
                            return;
                        }

                        String resultText = jsonResponse
                                .getJSONArray("candidates")
                                .getJSONObject(0)
                                .getJSONObject("content")
                                .getJSONArray("parts")
                                .getJSONObject(0)
                                .getString("text");

                        Log.d("GEMINI_RESP", "Success!");
                        mainHandler.post(() -> callback.onSuccess(resultText));

                    } catch (Exception e) {
                        Log.e("GEMINI_RESP", "Parse Error: " + e.getMessage());
                        mainHandler.post(() -> callback.onFailure("PARSE_ERROR: " + e.getMessage()));
                    }
                } else {
                    String errorBody = response.body() != null ? response.body().string() : "No error body";
                    Log.e("GEMINI_RESP", "HTTP Error: " + response.code() + " - " + errorBody);

                    String errorMsg;
                    if (response.code() == 401) {
                        errorMsg = "AUTH_ERROR: Invalid API key";
                    } else if (response.code() == 429) {
                        errorMsg = "QUOTA_EXCEEDED";
                    } else if (response.code() == 403) {
                        errorMsg = "AUTH_ERROR";
                    } else if (response.code() == 400) {
                        errorMsg = "BAD_REQUEST";
                    } else if (response.code() == 404) {
                        errorMsg = "MODEL_NOT_FOUND";
                    } else {
                        errorMsg = "HTTP " + response.code();
                    }

                    mainHandler.post(() -> callback.onFailure(errorMsg));
                }
            } catch (Exception e) {
                Log.e("GEMINI_RESP", "Exception: " + e.getMessage(), e);
                mainHandler.post(() -> callback.onFailure("EXCEPTION: " + e.getMessage()));
            }
        }).start();
    }
}