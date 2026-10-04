package com.example.capstone;

import android.content.Context;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

public class Bible_Verse_Adapter extends BaseAdapter {

    private final Context context;

    private final List<BibleverseModel> displayList;
    private final List<BibleverseModel> originalList;

    public Bible_Verse_Adapter(
            Context context,
            List<BibleverseModel> list
    ) {

        this.context = context;

        displayList = new ArrayList<>();
        originalList = new ArrayList<>();

        if (list != null) {

            displayList.addAll(list);
            originalList.addAll(list);
        }
    }

    public void updateOriginalList(
            List<BibleverseModel> list
    ) {

        originalList.clear();
        displayList.clear();

        if (list != null) {

            originalList.addAll(list);
            displayList.addAll(list);
        }

        notifyDataSetChanged();
    }

    public void setOriginalList(
            List<BibleverseModel> list
    ) {

        originalList.clear();

        if (list != null) {
            originalList.addAll(list);
        }

        notifyDataSetChanged();
    }

    public void setDisplayList(
            List<BibleverseModel> list
    ) {

        displayList.clear();

        if (list != null) {
            displayList.addAll(list);
        }

        notifyDataSetChanged();
    }

    public void restoreOriginalList() {

        displayList.clear();
        displayList.addAll(originalList);

        notifyDataSetChanged();
    }

    public void clearAll() {

        displayList.clear();

        notifyDataSetChanged();
    }

    public void showSearchResult(
            BibleverseModel verse
    ) {

        displayList.clear();

        if (verse != null) {
            displayList.add(verse);
        }

        notifyDataSetChanged();
    }

    public void addSearchResult(
            BibleverseModel verse
    ) {

        if (verse != null) {

            displayList.add(verse);

            notifyDataSetChanged();
        }
    }

    public void addVerse(
            BibleverseModel verse
    ) {

        if (verse != null) {

            displayList.add(verse);

            notifyDataSetChanged();
        }
    }

    public void filter(
            String query
    ) {

        displayList.clear();

        if (
                query == null ||
                        query.trim().isEmpty()
        ) {

            displayList.addAll(originalList);

        } else {

            String lower =
                    query.toLowerCase().trim();

            for (
                    BibleverseModel item :
                    originalList
            ) {

                if (item == null) {
                    continue;
                }

                boolean referenceMatch =
                        item.getReference() != null &&
                                item.getReference()
                                        .toLowerCase()
                                        .contains(lower);

                boolean textMatch =
                        item.getText() != null &&
                                item.getText()
                                        .toLowerCase()
                                        .contains(lower);

                if (
                        referenceMatch ||
                                textMatch
                ) {

                    displayList.add(item);
                }
            }
        }

        notifyDataSetChanged();
    }

    @Override
    public int getCount() {

        return displayList.size();
    }

    @Override
    public Object getItem(
            int position
    ) {

        return displayList.get(position);
    }

    @Override
    public long getItemId(
            int position
    ) {

        return position;
    }

    @Override
    public View getView(
            int position,
            View convertView,
            ViewGroup parent
    ) {

        ViewHolder holder;

        if (convertView == null) {

            convertView =
                    LayoutInflater
                            .from(context)
                            .inflate(
                                    R.layout.item_category_card,
                                    parent,
                                    false
                            );

            holder = new ViewHolder();

            holder.tvCardTitle =
                    convertView.findViewById(
                            R.id.tvCardTitle
                    );

            holder.tvCardBody =
                    convertView.findViewById(
                            R.id.tvCardBody
                    );

            if (
                    holder.tvCardTitle == null ||
                            holder.tvCardBody == null
            ) {

                Log.e(
                        "BIBLE_ADAPTER",
                        "tvCardTitle or tvCardBody is missing from item_category_card.xml"
                );

                return convertView;
            }

            convertView.setTag(holder);

        } else {

            holder =
                    (ViewHolder)
                            convertView.getTag();
        }

        if (holder == null) {
            return convertView;
        }

        if (
                position < 0 ||
                        position >= displayList.size()
        ) {

            return convertView;
        }

        BibleverseModel item =
                displayList.get(position);

        if (item == null) {

            holder.tvCardTitle.setText("");
            holder.tvCardBody.setText("");

            return convertView;
        }

        String reference =
                item.getReference();

        String text =
                item.getText();

        holder.tvCardTitle.setText(
                reference != null
                        ? reference
                        : ""
        );

        holder.tvCardBody.setText(
                text != null
                        ? text
                        : ""
        );

        Log.d(
                "BIBLE_ADAPTER",
                "Displaying: " +
                        reference
        );

        return convertView;
    }

    private static class ViewHolder {

        TextView tvCardTitle;
        TextView tvCardBody;
    }
}