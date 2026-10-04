package com.example.capstone;

import android.content.Context;
import android.content.Intent;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class HistoryAdapter extends RecyclerView.Adapter<HistoryAdapter.ViewHolder> {

    private List<HistoryModel> historyList;
    private Context context;

    public HistoryAdapter(List<HistoryModel> historyList) {
        this.historyList = historyList;
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        context = parent.getContext();
        View view = LayoutInflater.from(context).inflate(R.layout.item_history, parent, false);
        return new ViewHolder(view);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        HistoryModel history = historyList.get(position);
        
        holder.tvCode.setText("Room: " + history.getRoomCode().toUpperCase());
        holder.tvType.setText(history.getActivityType().toUpperCase());
        
        SimpleDateFormat sdf = new SimpleDateFormat("MMM dd, yyyy - HH:mm", Locale.getDefault());
        holder.tvDate.setText(sdf.format(new Date(history.getTimestamp())));

        holder.itemView.setOnClickListener(v -> {
            Intent intent = new Intent(context, response_activity.class);
            intent.putExtra("roomCode", history.getRoomCode());
            intent.putExtra("activityType", history.getActivityType());
            context.startActivity(intent);
        });
    }

    @Override
    public int getItemCount() {
        return historyList.size();
    }

    public static class ViewHolder extends RecyclerView.ViewHolder {
        TextView tvDate, tvType, tvCode;

        public ViewHolder(@NonNull View itemView) {
            super(itemView);
            tvDate = itemView.findViewById(R.id.tvHistoryDate);
            tvType = itemView.findViewById(R.id.tvHistoryType);
            tvCode = itemView.findViewById(R.id.tvHistoryCode);
        }
    }
}