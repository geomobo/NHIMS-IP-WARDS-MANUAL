package com.example.capstone;

public class HistoryModel {
    private String roomCode;
    private String activityType;
    private long timestamp;

    public HistoryModel() {}

    public HistoryModel(String roomCode, String activityType, long timestamp) {
        this.roomCode = roomCode;
        this.activityType = activityType;
        this.timestamp = timestamp;
    }

    public String getRoomCode() { return roomCode; }
    public String getActivityType() { return activityType; }
    public long getTimestamp() { return timestamp; }
}