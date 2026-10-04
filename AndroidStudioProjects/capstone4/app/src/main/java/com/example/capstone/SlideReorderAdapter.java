package com.example.capstone;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.ItemTouchHelper;
import androidx.recyclerview.widget.RecyclerView;

import java.util.Collections;
import java.util.List;

public class SlideReorderAdapter extends RecyclerView.Adapter<SlideReorderAdapter.ViewHolder> {

    private final List<SlideModel> slides;
    private OnSlideClickListener clickListener;

    public interface OnSlideClickListener {
        void onSlideClick(int position);
        void onEditClick(int position);
    }

    public SlideReorderAdapter(List<SlideModel> slides) {
        this.slides = slides;
    }

    public void setOnSlideClickListener(OnSlideClickListener listener) {
        this.clickListener = listener;
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        View view = LayoutInflater.from(parent.getContext())
                .inflate(R.layout.item_slide_reorder, parent, false);
        return new ViewHolder(view);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        SlideModel slide = slides.get(position);

        holder.tvSlideNumber.setText(String.format("%02d", position + 1));
        holder.tvSlideTitle.setText(slide.getTitle());

        // Toggle interactive badges based on module presence
        if (holder.badgePoll != null) {
            holder.badgePoll.setVisibility(slide.hasPoll() ? View.VISIBLE : View.GONE);
        }
        if (holder.badgeQuiz != null) {
            holder.badgeQuiz.setVisibility(slide.hasQuiz() ? View.VISIBLE : View.GONE);
        }
        if (holder.badgeOpenQuestion != null) {
            holder.badgeOpenQuestion.setVisibility(slide.hasOpenQuestion() ? View.VISIBLE : View.GONE);
        }

        holder.itemView.setOnClickListener(v -> {
            int currentPos = holder.getAdapterPosition();
            if (clickListener != null && currentPos != RecyclerView.NO_POSITION) {
                clickListener.onSlideClick(currentPos);
            }
        });

        if (holder.ivEditSlide != null) {
            holder.ivEditSlide.setOnClickListener(v -> {
                int currentPos = holder.getAdapterPosition();
                if (clickListener != null && currentPos != RecyclerView.NO_POSITION) {
                    clickListener.onEditClick(currentPos);
                }
            });
        }
    }

    @Override
    public int getItemCount() {
        return slides.size();
    }

    public void onItemMove(int fromPosition, int toPosition) {
        if (fromPosition < toPosition) {
            for (int i = fromPosition; i < toPosition; i++) {
                Collections.swap(slides, i, i + 1);
            }
        } else {
            for (int i = fromPosition; i > toPosition; i--) {
                Collections.swap(slides, i, i - 1);
            }
        }

        notifyItemMoved(fromPosition, toPosition);
        notifyItemRangeChanged(
                Math.min(fromPosition, toPosition),
                Math.abs(fromPosition - toPosition) + 1
        );
    }

    public static class ViewHolder extends RecyclerView.ViewHolder {

        TextView tvSlideNumber;
        TextView tvSlideTitle;
        ImageView ivDragHandle;
        ImageView ivEditSlide;
        TextView badgePoll;
        TextView badgeQuiz;
        TextView badgeOpenQuestion;

        public ViewHolder(@NonNull View itemView) {
            super(itemView);

            tvSlideNumber = itemView.findViewById(R.id.tvSlideNumber);
            tvSlideTitle = itemView.findViewById(R.id.tvSlideTitle);
            ivDragHandle = itemView.findViewById(R.id.ivDragHandle);
            ivEditSlide = itemView.findViewById(R.id.ivEditSlide);
            badgePoll = itemView.findViewById(R.id.badgePoll);
            badgeQuiz = itemView.findViewById(R.id.badgeQuiz);
            badgeOpenQuestion = itemView.findViewById(R.id.badgeOpenQuestion);
        }
    }

    public static class TouchHelperCallback extends ItemTouchHelper.SimpleCallback {

        private final SlideReorderAdapter adapter;

        public TouchHelperCallback(SlideReorderAdapter adapter) {
            super(ItemTouchHelper.UP | ItemTouchHelper.DOWN, 0);
            this.adapter = adapter;
        }

        @Override
        public boolean onMove(
                @NonNull RecyclerView recyclerView,
                @NonNull RecyclerView.ViewHolder source,
                @NonNull RecyclerView.ViewHolder target
        ) {
            adapter.onItemMove(
                    source.getAdapterPosition(),
                    target.getAdapterPosition()
            );
            return true;
        }

        @Override
        public void onSwiped(@NonNull RecyclerView.ViewHolder viewHolder, int direction) {
            // Swipe disabled
        }
    }
}