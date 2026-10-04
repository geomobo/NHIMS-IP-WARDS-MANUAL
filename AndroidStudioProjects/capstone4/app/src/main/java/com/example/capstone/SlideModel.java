package com.example.capstone;

import java.util.Map;

public class SlideModel {
    private int slideNumber;
    private String title;
    private String content;

    private Map<String, Object> ai_modules;
    private Map<String, Object> manual_modules;
    private Map<String, Object> modules;

    // Required empty constructor for Firebase JSON deserialization
    public SlideModel() {}

    public SlideModel(int slideNumber, String title, String content) {
        this.slideNumber = slideNumber;
        this.title = title;
        this.content = content;
    }

    public int getSlideNumber() { return slideNumber; }
    public void setSlideNumber(int slideNumber) { this.slideNumber = slideNumber; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }

    public Map<String, Object> getAi_modules() { return ai_modules; }
    public void setAi_modules(Map<String, Object> ai_modules) { this.ai_modules = ai_modules; }

    public Map<String, Object> getManual_modules() { return manual_modules; }
    public void setManual_modules(Map<String, Object> manual_modules) { this.manual_modules = manual_modules; }

    public Map<String, Object> getModules() { return modules; }
    public void setModules(Map<String, Object> modules) { this.modules = modules; }

    // Helper checks for interactive badges
    public boolean hasPoll() {
        return (ai_modules != null && ai_modules.containsKey("poll")) ||
                (manual_modules != null && manual_modules.containsKey("poll")) ||
                (modules != null && modules.containsKey("poll"));
    }

    public boolean hasQuiz() {
        return (ai_modules != null && ai_modules.containsKey("quiz")) ||
                (manual_modules != null && manual_modules.containsKey("quiz")) ||
                (modules != null && modules.containsKey("quiz"));
    }

    public boolean hasOpenQuestion() {
        return (ai_modules != null && ai_modules.containsKey("open_question")) ||
                (manual_modules != null && manual_modules.containsKey("open_question")) ||
                (modules != null && modules.containsKey("open_question"));
    }
}