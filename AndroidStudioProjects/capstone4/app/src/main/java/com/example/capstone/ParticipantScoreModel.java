package com.example.capstone;

public class ParticipantScoreModel {
    private String userID;
    private int correctCount;
    private int totalAnswered;

    public ParticipantScoreModel(String userID, int correctCount, int totalAnswered) {
        this.userID = userID;
        this.correctCount = correctCount;
        this.totalAnswered = totalAnswered;
    }

    public String getUserID() { return userID; }
    public int getCorrectCount() { return correctCount; }
    public int getTotalAnswered() { return totalAnswered; }
}