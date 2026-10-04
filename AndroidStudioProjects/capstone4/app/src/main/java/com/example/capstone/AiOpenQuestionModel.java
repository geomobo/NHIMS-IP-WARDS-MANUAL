package com.example.capstone;

public class AiOpenQuestionModel {

    private String question;

    public AiOpenQuestionModel() {
        // Required for Firebase
    }

    public AiOpenQuestionModel(String question) {
        this.question = question;
    }

    public String getQuestion() {
        return question;
    }

    public void setQuestion(String question) {
        this.question = question;
    }
}