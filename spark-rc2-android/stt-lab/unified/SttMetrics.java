package ro.spark.memory.stt.lab;

/** Word edit distance on explicit pre-normalized reference/hypothesis. */
public final class SttMetrics {
    private SttMetrics(){}
    public static double wer(String ref,String hyp){
        if(ref==null||hyp==null||ref.length()>500||hyp.length()>500)throw new IllegalArgumentException("Invalid input");
        String[] a=ref.trim().isEmpty()?new String[0]:ref.trim().split("\\s+");
        String[] b=hyp.trim().isEmpty()?new String[0]:hyp.trim().split("\\s+");
        if(a.length==0)throw new IllegalArgumentException("Empty reference");
        int[] prev=new int[b.length+1],cur=new int[b.length+1];
        for(int j=0;j<=b.length;j++)prev[j]=j;
        for(int i=1;i<=a.length;i++){
            cur[0]=i;
            for(int j=1;j<=b.length;j++)cur[j]=Math.min(Math.min(prev[j]+1,cur[j-1]+1),prev[j-1]+(a[i-1].equals(b[j-1])?0:1));
            int[] tmp=prev;prev=cur;cur=tmp;
        }
        return (double)prev[b.length]/a.length;
    }
}
