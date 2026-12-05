package ro.spark.memory.stt.lab;
public final class SttMetricsTest {
    private static int n;
    private static void eq(double a,double b){if(Math.abs(a-b)>1e-9)throw new AssertionError(a+" != "+b);n++;}
    public static void main(String[] args){
        eq(SttMetrics.wer("a b","a b"),0);eq(SttMetrics.wer("a b","a c"),0.5);
        eq(SttMetrics.wer("a b","a"),0.5);eq(SttMetrics.wer("a b","a b c"),0.5);
        eq(SttMetrics.wer("a b",""),1);eq(SttMetrics.wer("a","b c d"),3);
        eq(SttMetrics.wer("a  b","a b"),0);
        try{SttMetrics.wer("","x");throw new AssertionError();}catch(IllegalArgumentException expected){n++;}
        System.out.println("STT_METRICS="+n+"/"+n+" PASS");
    }
}
