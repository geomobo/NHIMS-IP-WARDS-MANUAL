package com.example.capstone;
import java.util.List;
public class question_activity {

    public String questions;
    public List<String> options;
    public String correct_answers;


    public question_activity(String questions, List<String> options, String correct_answers) {
        this.questions = questions;
        this.options = options;
        this.correct_answers = correct_answers;
    }

}
