package com.example.capstone;


import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

public class session_manager {

    //stored locally
    private static String PREF_NAME = "UsersSession";
    private static final String key_user_id = "userdID";
    private static final String key_logged = "isloggedin";
    private static final String key_username = "username";
    private static final String key_session_code = "session_code";

    private SharedPreferences sp;
    private SharedPreferences.Editor editor;


    public session_manager(Context context){
        this.sp = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        this.editor = sp.edit();
    }

    public void loginSession(String userId, String username){
        editor.putBoolean(key_logged, true);
        editor.putString(key_user_id, userId);
        editor.putString(key_username, username);
        editor.apply();

    }

    public void createSession(String sessionCode){
        editor.putString(key_session_code, sessionCode);
        editor.apply();
    }

    //the getters
    public boolean isloggedin(){
        return sp.getBoolean(key_logged, false);
    }

    public String getUserID(){
        return sp.getString(key_user_id, null);
    }

    public String getUsername(){
        return sp.getString(key_username, null);
    }

    public String sessionCode(){
        return sp.getString(key_session_code, null);
    }


    //for log out functionality
    public void logout(){
        editor.clear();
        editor.apply();
    }


}


