package com.example.capstone;

import java.util.List;

public class QuestionModel {
    private String questionText;
    private List<String> choices;
    private int correctAnswerIndex; // Storing the index (0 to 3) simplifies comparison later

    // Required empty constructor for Firebase Realtime Database / Firestore serialization
    public QuestionModel() {}

    public QuestionModel(String questionText, List<String> choices, int correctAnswerIndex) {
        this.questionText = questionText;
        this.choices = choices;
        this.correctAnswerIndex = correctAnswerIndex;
    }

    // Getters and Setters
    public String getQuestionText() { return questionText; }
    public void setQuestionText(String questionText) { this.questionText = questionText; }

    public List<String> getChoices() { return choices; }
    public void setChoices(List<String> choices) { this.choices = choices; }

    public int getCorrectAnswerIndex() { return correctAnswerIndex; }
    public void setCorrectAnswerIndex(int correctAnswerIndex) { this.correctAnswerIndex = correctAnswerIndex; }
}