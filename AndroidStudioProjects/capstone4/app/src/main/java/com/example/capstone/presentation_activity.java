package com.example.capstone;

import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.util.Log;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import com.google.firebase.FirebaseApp;
import com.google.firebase.appcheck.FirebaseAppCheck;
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;

public class presentation_activity extends AppCompatActivity {

    private TextView tv9;
    private EditText searchbar;
    private ListView lvVerseList;

    private final String TAG = "presentation_activity";

    private FirebaseCon firebaseCon;
    private ArrayList<BibleverseModel> verselist;
    private Bible_Verse_Adapter adapter;
    private Gemini_services gemini;
    private YouVersionServices youVersion;
    private Handler timeoutHandler;

    private static final String[] BIBLE_BOOKS = {
            "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy",
            "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel",
            "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles",
            "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Psalm",
            "Proverbs", "Ecclesiastes", "Song of Solomon", "Song of Songs",
            "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel",
            "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah",
            "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
            "Matthew", "Mark", "Luke", "John", "Acts",
            "Romans", "1 Corinthians", "2 Corinthians", "Galatians",
            "Ephesians", "Philippians", "Colossians", "1 Thessalonians",
            "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
            "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John",
            "3 John", "Jude", "Revelation"
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.presentation_activity);

        getWindow().getDecorView().post(() -> ActionBarUtils.hide(presentation_activity.this));

        FirebaseApp.initializeApp(this);

        FirebaseAppCheck firebaseAppCheck = FirebaseAppCheck.getInstance();
        firebaseAppCheck.installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
        );

        firebaseCon = new FirebaseCon();
        gemini = new Gemini_services(this);

        Nav_handler.nav(this, "history");

        OkHttpClient client = new OkHttpClient.Builder()
                .connectTimeout(30, TimeUnit.SECONDS)
                .readTimeout(30, TimeUnit.SECONDS)
                .build();
        youVersion = new YouVersionServices(client);

        timeoutHandler = new Handler();

        tv9 = findViewById(R.id.tv9);
        searchbar = findViewById(R.id.searchbar);
        lvVerseList = findViewById(R.id.lvVerseList);

        verselist = new ArrayList<>();
        adapter = new Bible_Verse_Adapter(this, verselist);
        lvVerseList.setAdapter(adapter);


        String text = "BIBLE CONNECT";
        SpannableString ss = new SpannableString(text);

        int green = ContextCompat.getColor(this, R.color.green);
        int blue = ContextCompat.getColor(this, R.color.blue);

        ss.setSpan(new ForegroundColorSpan(green), 0, 5, SpannableString.SPAN_EXCLUSIVE_EXCLUSIVE);
        ss.setSpan(new ForegroundColorSpan(blue), 6, 13, SpannableString.SPAN_EXCLUSIVE_EXCLUSIVE);
        tv9.setText(ss);


        lvVerseList.setOnItemClickListener((parent, view, position, id) -> {


            BibleverseModel verse = (BibleverseModel) adapter.getItem(position);
            if (verse != null) {
                String reference = verse.getReference();
                String versetext = verse.getText();

                Intent intent = new Intent(presentation_activity.this, aiprompt_activity.class);
                intent.putExtra("Reference", reference);
                intent.putExtra("Text", versetext);
                startActivity(intent);
            }


        });

        loadBibleVerses();
        setupSearch();
    }

    private void loadBibleVerses() {
        firebaseCon.getBibleVerses(new FirebaseCon.bible_verses_callback() {
            @Override
            public void onVersesReceived(List<BibleverseModel> verses) {
                verselist.clear();
                verselist.addAll(verses);
                adapter.updateOriginalList(verses);
                adapter.notifyDataSetChanged();
                Log.d(TAG, "Loaded " + verses.size() + " verses from Firebase");
            }

            @Override
            public void onError(String message) {
                Log.e(TAG, "Failed to load Bible verses: " + message);
            }
        });
    }

    private void setupSearch() {
        searchbar.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                String query = searchbar.getText().toString().trim();

                if (query.isEmpty()) {
                    adapter.restoreOriginalList();
                    return true;
                }

                performSearch(query);
                return true;
            }
            return false;
        });
    }

    private void performSearch(String query) {
        if (isBibleReference(query)) {
            searchYouVersion(query);
        } else {
            searchWithGemini(query);
        }
    }

    private boolean isBibleReference(String query) {
        if (query == null || query.trim().isEmpty()) return false;

        String trimmed = query.trim();

        for (String book : BIBLE_BOOKS) {
            if (book.equalsIgnoreCase(trimmed)) {
                return true;
            }
        }

        String patternWithChapter = "^(\\d?\\s*[a-zA-Z]+)\\s+(\\d+)$";
        if (trimmed.matches(patternWithChapter)) {
            String bookName = trimmed.replaceAll("\\s+\\d+$", "").trim();
            for (String book : BIBLE_BOOKS) {
                if (book.equalsIgnoreCase(bookName)) {
                    return true;
                }
            }
        }

        String patternWithVerse = "^(\\d?\\s*[a-zA-Z]+)\\s+(\\d+):(\\d+)$";
        if (trimmed.matches(patternWithVerse)) {
            String bookName = trimmed.replaceAll("\\s+\\d+:\\d+$", "").trim();
            for (String book : BIBLE_BOOKS) {
                if (book.equalsIgnoreCase(bookName)) {
                    return true;
                }
            }
        }

        return false;
    }

    private void searchYouVersion(String query) {
        adapter.clearAll();

        youVersion.getVerse(query, new YouVersionServices.YouVersionCallback() {
            @Override
            public void onSuccess(String response, String reference) {
                runOnUiThread(() -> {
                    adapter.addSearchResult(new BibleverseModel(reference, response));
                });
            }

            @Override
            public void onFailure(String message) {
                Log.e("YOUVERSION", "Failed: " + message);
                runOnUiThread(() -> fallbackToFirebaseFilter(query));
            }
        });
    }

    private void searchWithGemini(String query) {
        if (query.trim().isEmpty()) {
            adapter.restoreOriginalList();
            return;
        }

        String prompt = "You are a Bible verse reference finder. " +
                "For the topic: \"" + query + "\", " +
                "find 3 to 5 relevant Bible verses. " +
                "Return ONLY a JSON array of complete verse references like: " +
                "[\"John 3:16\", \"1 John 4:8\", \"Romans 5:8\"] " +
                "Each reference must be a valid Bible passage (Book Chapter:Verse format). " +
                "DO NOT include just a book name without chapter and verse. " +
                "If the topic is not biblical, respond with: [\"OFF_TOPIC\"]";

        timeoutHandler.removeCallbacksAndMessages(null);

        Runnable timeoutRunnable = () -> {
            Log.w("GEMINI", "Timeout - falling back");
            runOnUiThread(() -> fallbackToFirebaseFilter(query));
        };
        timeoutHandler.postDelayed(timeoutRunnable, 65000);

        gemini.askGemini(prompt, new Gemini_services.gemini_callback() {
            @Override
            public void onSuccess(String response) {
                timeoutHandler.removeCallbacks(timeoutRunnable);
                if (BuildConfig.DEBUG) {
                    Log.d("GEMINI", "Response received successfully.");
                }
                processGeminiResponse(response, query);
            }

            @Override
            public void onFailure(String message) {
                timeoutHandler.removeCallbacks(timeoutRunnable);
                Log.e("GEMINI", "Failed: " + message);
                runOnUiThread(() -> fallbackToFirebaseFilter(query));
            }
        });
    }

    private void processGeminiResponse(String response, String originalQuery) {
        try {
            if (response == null || response.trim().isEmpty()) {
                fallbackToFirebaseFilter(originalQuery);
                return;
            }

            String cleanResponse = response.trim()
                    .replaceAll("```json\\s*", "")
                    .replaceAll("```\\s*", "")
                    .trim();

            if (cleanResponse.contains("OFF_TOPIC")) {
                runOnUiThread(() -> {
                    adapter.clearAll();
                });
                return;
            }

            int start = cleanResponse.indexOf("[");
            int end = cleanResponse.lastIndexOf("]");

            if (start == -1 || end == -1) {
                Log.e("GEMINI", "No JSON array found");
                fallbackToFirebaseFilter(originalQuery);
                return;
            }

            String jsonString = cleanResponse.substring(start, end + 1);
            JSONArray references = new JSONArray(jsonString);

            if (references.length() == 0) {
                fallbackToFirebaseFilter(originalQuery);
                return;
            }

            runOnUiThread(() -> adapter.clearAll());

            for (int i = 0; i < references.length(); i++) {
                String reference = references.getString(i).trim();
                if (isBibleReference(reference)) {
                    fetchVerseFromYouVersion(reference);
                } else {
                    Log.w("GEMINI", "Invalid reference: " + reference);
                }
            }

            if (adapter.getCount() == 0) {
                runOnUiThread(() -> fallbackToFirebaseFilter(originalQuery));
            }

        } catch (Exception e) {
            Log.e("GEMINI", "Error: " + e.getMessage());
            fallbackToFirebaseFilter(originalQuery);
        }
    }

    private void fetchVerseFromYouVersion(String reference) {
        youVersion.getVerse(reference, new YouVersionServices.YouVersionCallback() {
            @Override
            public void onSuccess(String response, String reference) {
                runOnUiThread(() -> {
                    adapter.addSearchResult(new BibleverseModel(reference, response));
                    Log.d("YOUVERSION", "Added: " + reference);
                });
            }

            @Override
            public void onFailure(String message) {
                Log.e("YOUVERSION", "Failed to fetch: " + reference);
                runOnUiThread(() -> {
                    if (adapter.getCount() == 0) {
                        fallbackToFirebaseFilter(reference);
                    }
                });
            }
        });
    }

    private void fallbackToFirebaseFilter(String query) {
        runOnUiThread(() -> {
            adapter.filter(query);
            if (adapter.getCount() == 0) {
                adapter.restoreOriginalList();
            }
        });
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (timeoutHandler != null) {
            timeoutHandler.removeCallbacksAndMessages(null);
        }
    }
}