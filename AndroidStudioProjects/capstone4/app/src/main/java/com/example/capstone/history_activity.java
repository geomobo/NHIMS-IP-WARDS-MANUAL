package com.example.capstone;

import android.os.Bundle;
import android.util.Log;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.ArrayList;
import java.util.List;

public class history_activity extends AppCompatActivity {

    private RecyclerView rvHistory;
    private HistoryAdapter adapter;
    private List<HistoryModel> historyList;
    private session_manager session;
    private DatabaseReference roomsRef;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.history_activity);

        ActionBarUtils.hide(this);
        Nav_handler.nav(this, "history");

        session = new session_manager(this);
        String userId = session.getUserID();

        rvHistory = findViewById(R.id.rvHistory);
        rvHistory.setLayoutManager(new LinearLayoutManager(this));
        
        historyList = new ArrayList<>();
        adapter = new HistoryAdapter(historyList);
        rvHistory.setAdapter(adapter);

        roomsRef = FirebaseDatabase.getInstance("https://capstone-3a6a7-default-rtdb.asia-southeast1.firebasedatabase.app/")
                .getReference("rooms");

        if (userId != null) {
            loadHistory(userId);
        }
    }

    private void loadHistory(String userId) {
        roomsRef.orderByChild("hostID").equalTo(userId).addValueEventListener(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                historyList.clear();
                for (DataSnapshot ds : snapshot.getChildren()) {
                    String code = ds.child("roomCode").getValue(String.class);
                    String type = ds.child("activityType").getValue(String.class);
                    Long timestamp = ds.child("timestamp").getValue(Long.class);
                    
                    // Fallback timestamp if not yet implemented in all rooms
                    if (timestamp == null) timestamp = System.currentTimeMillis();

                    if (code != null && type != null) {
                        historyList.add(new HistoryModel(code, type, timestamp));
                    }
                }
                // Sort by newest first
                historyList.sort((a, b) -> Long.compare(b.getTimestamp(), a.getTimestamp()));
                adapter.notifyDataSetChanged();
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
                Log.e("HISTORY", error.getMessage());
            }
        });
    }
}