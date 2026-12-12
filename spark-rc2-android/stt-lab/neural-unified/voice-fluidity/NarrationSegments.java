package ro.spark.memory.neural.lab;
import java.util.*;
public final class NarrationSegments {
    private NarrationSegments(){}
    public static List<String> split(String text){
        if(text==null||text.trim().isEmpty()||text.length()>1000)throw new IllegalArgumentException("text");
        List<String> out=new ArrayList<>();StringBuilder part=new StringBuilder();
        for(String word:text.trim().split("\\s+")){
            if(part.length()>0&&part.length()+1+word.length()>160){out.add(part.toString());part.setLength(0);}
            if(part.length()>0)part.append(' ');part.append(word);
            if(part.length()>=65&&word.matches(".*[.!?;]$")){out.add(part.toString());part.setLength(0);}
        }
        if(part.length()>0)out.add(part.toString());return out;
    }
}
