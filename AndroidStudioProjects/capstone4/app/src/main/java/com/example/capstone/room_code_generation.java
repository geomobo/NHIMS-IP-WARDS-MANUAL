package com.example.capstone;

import java.security.SecureRandom;

public class room_code_generation {

    private static final String characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private  static final int code_length = 6;
    private  static final SecureRandom random = new SecureRandom();

    public static String generateRoomCode(){
        StringBuilder code = new StringBuilder(code_length);
        for(int i = 0; i < code_length; i++){
            int index = random.nextInt(characters.length());
            code.append(characters.charAt(index));
        }
        return code.toString().toUpperCase();
    }

}
