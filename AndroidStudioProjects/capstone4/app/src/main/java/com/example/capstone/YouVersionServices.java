package com.example.capstone;

import static com.example.capstone.BuildConfig.YOU_VERSION_API_KEY;

import android.util.Log;

import androidx.annotation.NonNull;

import org.json.JSONObject;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

public class YouVersionServices {

    private final String tag = "YOUVERSION";
    private final OkHttpClient client;

    // USFM Book Code Mapping
    private static final Map<String, String> BOOK_MAP = new HashMap<>();

    static {
        BOOK_MAP.put("genesis", "GEN");
        BOOK_MAP.put("exodus", "EXO");
        BOOK_MAP.put("leviticus", "LEV");
        BOOK_MAP.put("numbers", "NUM");
        BOOK_MAP.put("deuteronomy", "DEU");
        BOOK_MAP.put("joshua", "JOS");
        BOOK_MAP.put("judges", "JDG");
        BOOK_MAP.put("ruth", "RUT");
        BOOK_MAP.put("1 samuel", "1SA");
        BOOK_MAP.put("2 samuel", "2SA");
        BOOK_MAP.put("1 kings", "1KI");
        BOOK_MAP.put("2 kings", "2KI");
        BOOK_MAP.put("1 chronicles", "1CH");
        BOOK_MAP.put("2 chronicles", "2CH");
        BOOK_MAP.put("ezra", "EZR");
        BOOK_MAP.put("nehemiah", "NEH");
        BOOK_MAP.put("esther", "EST");
        BOOK_MAP.put("job", "JOB");
        BOOK_MAP.put("psalms", "PSA");
        BOOK_MAP.put("psalm", "PSA");
        BOOK_MAP.put("proverbs", "PRO");
        BOOK_MAP.put("ecclesiastes", "ECC");
        BOOK_MAP.put("song of solomon", "SNG");
        BOOK_MAP.put("isaiah", "ISA");
        BOOK_MAP.put("jeremiah", "JER");
        BOOK_MAP.put("lamentations", "LAM");
        BOOK_MAP.put("ezekiel", "EZK");
        BOOK_MAP.put("daniel", "DAN");
        BOOK_MAP.put("hosea", "HOS");
        BOOK_MAP.put("joel", "JOL");
        BOOK_MAP.put("amos", "AMO");
        BOOK_MAP.put("obadiah", "OBA");
        BOOK_MAP.put("jonah", "JON");
        BOOK_MAP.put("micah", "MIC");
        BOOK_MAP.put("nahum", "NAM");
        BOOK_MAP.put("habakkuk", "HAB");
        BOOK_MAP.put("zephaniah", "ZEP");
        BOOK_MAP.put("haggai", "HAG");
        BOOK_MAP.put("zechariah", "ZEC");
        BOOK_MAP.put("malachi", "MAL");
        BOOK_MAP.put("matthew", "MAT");
        BOOK_MAP.put("mark", "MRK");
        BOOK_MAP.put("luke", "LUK");
        BOOK_MAP.put("john", "JHN");
        BOOK_MAP.put("acts", "ACT");
        BOOK_MAP.put("romans", "ROM");
        BOOK_MAP.put("1 corinthians", "1CO");
        BOOK_MAP.put("2 corinthians", "2CO");
        BOOK_MAP.put("galatians", "GAL");
        BOOK_MAP.put("ephesians", "EPH");
        BOOK_MAP.put("philippians", "PHP");
        BOOK_MAP.put("colossians", "COL");
        BOOK_MAP.put("1 thessalonians", "1TH");
        BOOK_MAP.put("2 thessalonians", "2TH");
        BOOK_MAP.put("1 timothy", "1TI");
        BOOK_MAP.put("2 timothy", "2TI");
        BOOK_MAP.put("titus", "TIT");
        BOOK_MAP.put("philemon", "PHM");
        BOOK_MAP.put("hebrews", "HEB");
        BOOK_MAP.put("james", "JAS");
        BOOK_MAP.put("1 peter", "1PE");
        BOOK_MAP.put("2 peter", "2PE");
        BOOK_MAP.put("1 john", "1JN");
        BOOK_MAP.put("2 john", "2JN");
        BOOK_MAP.put("3 john", "3JN");
        BOOK_MAP.put("jude", "JUD");
        BOOK_MAP.put("revelation", "REV");
    }

    public interface YouVersionCallback {
        void onSuccess(String response, String reference);
        void onFailure(String message);
    }

    public YouVersionServices(OkHttpClient client) {
        this.client = client;
    }

    /**
     * Converts inputs like "James", "James 1", or "James 1:5" into standard USFM API formats ("JAS.1", "JAS.1.5").
     */
    private String formatReference(String query) {
        if (query == null || query.trim().isEmpty()) return "";

        String clean = query.trim().toLowerCase();

        // 1. Direct book name typed (e.g., "james" -> "JAS.1")
        if (BOOK_MAP.containsKey(clean)) {
            return BOOK_MAP.get(clean) + ".1";
        }

        // 2. Parse "Book Chapter:Verse" pattern
        Pattern pattern = Pattern.compile("^((?:[1-3]\\s+)?[a-z\\s]+)\\s*(\\d+)?(?::(\\d+))?$", Pattern.CASE_INSENSITIVE);
        Matcher matcher = pattern.matcher(clean);

        if (matcher.find()) {
            String book = matcher.group(1).trim();
            String chapter = matcher.group(2) != null ? matcher.group(2) : "1";
            String verse = matcher.group(3);

            String usfmCode = BOOK_MAP.containsKey(book)
                    ? BOOK_MAP.get(book)
                    : book.replaceAll("\\s+", "").toUpperCase();

            return verse != null
                    ? String.format("%s.%s.%s", usfmCode, chapter, verse)
                    : String.format("%s.%s", usfmCode, chapter);
        }

        return clean.replaceAll("\\s+", ".");
    }

    public void getVerse(String reference, YouVersionCallback callback) {

        String formattedReference = formatReference(reference);

        String url = "https://api.youversion.com/v1/bibles/111/passages/" + formattedReference;

        Log.d(tag, "Formatted URL : " + url);

        String apiKey = YOU_VERSION_API_KEY != null
                ? YOU_VERSION_API_KEY.replace("\"", "").trim()
                : "";

        Request request = new Request.Builder()
                .url(url)
                .addHeader("X-YVP-App-Key", apiKey)
                .addHeader("Accept", "application/json")
                .get()
                .build();

        client.newCall(request).enqueue(new okhttp3.Callback() {

            @Override
            public void onResponse(@NonNull Call call, @NonNull Response response) throws IOException {

                if (!response.isSuccessful()) {
                    Log.e(tag, "ERROR CODE : " + response.code() + " | " + response.message());
                    callback.onFailure("Passage not found or invalid format (HTTP " + response.code() + ")");
                    return;
                }

                if (response.body() == null) {
                    callback.onFailure("Empty response from server");
                    return;
                }

                String responseBody = response.body().string();
                Log.d(tag, "RESPONSE : " + responseBody);

                try {
                    JSONObject json = new JSONObject(responseBody);

                    String verseText = json.optString("content", json.optString("text", ""));
                    String verseReference = json.optString("reference", formattedReference);

                    if (verseText.isEmpty()) {
                        callback.onFailure("Verse text not found in response.");
                        return;
                    }

                    // Strip HTML formatting tags if returned by YouVersion
                    String cleanVerseText = android.text.Html.fromHtml(
                            verseText,
                            android.text.Html.FROM_HTML_MODE_LEGACY
                    ).toString().trim();

                    callback.onSuccess(cleanVerseText, verseReference);

                } catch (Exception e) {
                    Log.e(tag, "JSON ERROR : " + e.getMessage());
                    callback.onFailure("Invalid response parsing error.");
                }
            }

            @Override
            public void onFailure(@NonNull Call call, @NonNull IOException e) {
                Log.e(tag, "NETWORK ERROR : " + e.getMessage());
                callback.onFailure("Network error: " + e.getMessage());
            }
        });
    }
}