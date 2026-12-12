package ro.spark.memory.neural.lab;
import java.util.*;
public final class NarrationSegmentsTest{
 public static void main(String[] args){
  int n=0;
  for(String text:Arrays.asList("Întrebarea A. Varianta A: conductor. Varianta B: izolator. Varianta C: cablu.",String.join("",Collections.nCopies(900,"x")),String.join(" ",Collections.nCopies(100,"tensiune")), "  a   b  ")){
   if(text.length()>1000)continue;
   List<String> parts=NarrationSegments.split(text);
   if(!String.join(" ",parts).equals(text.trim().replaceAll("\\s+"," ")))throw new AssertionError("semantic loss");n++;
   if(parts.isEmpty()||parts.stream().anyMatch(String::isEmpty))throw new AssertionError("empty");n++;
  }
  System.out.println("NARRATION_SEGMENTS="+n+"/"+n+" PASS");
 }
}
