package com.example.capstone;

import java.util.List;

public class ModuleModel {
    private String type; // e.g., "poll", "quiz", "open"
    private String question;
    private List<String> options;

    // Required empty constructor for Firebase DataSnapshot.getValue(ModuleModel.class)
    public ModuleModel() {}

    public ModuleModel(String type, String question, List<String> options) {
        this.type = type;
        this.question = question;
        this.options = options;
    }

    // Getters
    public String getType() {
        return type;
    }

    public String getQuestion() {
        return question;
    }

    public List<String> getOptions() {
        return options;
    }

    // Setters
    public void setType(String type) {
        this.type = type;
    }

    public void setQuestion(String question) {
        this.question = question;
    }

    public void setOptions(List<String> options) {
        this.options = options;
    }
}