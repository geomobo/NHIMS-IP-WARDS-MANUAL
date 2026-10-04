package com.example.capstone;

import java.util.List;

public class AiPollModel {

    private String question;
    private List<String> choices;

    public AiPollModel() {
        // Required for Firebase
    }

    public AiPollModel(String question, List<String> choices) {
        this.question = question;
        this.choices = choices;
    }

    public String getQuestion() {
        return question;
    }

    public void setQuestion(String question) {
        this.question = question;
    }

    public List<String> getChoices() {
        return choices;
    }

    public void setChoices(List<String> choices) {
        this.choices = choices;
    }
}