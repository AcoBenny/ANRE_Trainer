package ro.spark.memory.experimental;

/** Pure bounded calibration policy, no Android dependency. A short owner-labelled
 * acoustic probe is not full physical qualification; thresholds are provisional. */
public final class AecSamplePolicy {
    public enum Action { NONE, PLAY, SPEAK, PASS, FAIL }
    private int stage=0,count=0,run=0,output=-1;
    private double noise=0,echo=0;
    private long last=-1,settle=-1;
    public Action sample(long ms,double rms,int samples,int speaker){
        if(stage>=3)return Action.NONE;
        if(ms<0||speaker< -1||!Double.isFinite(rms)||rms<0||rms>32768||samples!=320)return fail();
        if(last>=0&&ms<=last)return Action.NONE;
        long gap=last<0?20:ms-last;last=ms;
        if(gap>45||gap<10){run=0;if(stage==0||stage==1){count=0;}}
        if(stage==0){
            if(speaker>=0)return fail();
            noise=Math.max(noise,rms);
            if(++count>=30){if(noise<=0||noise>1500)return fail();stage=1;count=0;return Action.PLAY;}
            return Action.NONE;
        }
        if(speaker<0){run=0;if(stage==1&&output>=0){count=0;settle=ms+300;}return Action.NONE;}
        if(output<0){output=speaker;settle=ms+300;}
        if(speaker!=output)return fail();
        if(ms<settle)return Action.NONE;
        if(stage==1){
            echo=Math.max(echo,rms);
            if(++count>=50){if(echo>3000)return fail();stage=2;return Action.SPEAK;}
            return Action.NONE;
        }
        if(rms>=threshold())run++;else run=0;
        if(run>=8){stage=3;return Action.PASS;}
        return Action.NONE;
    }
    private Action fail(){stage=4;return Action.FAIL;}
    public double threshold(){return Math.max(600,Math.max(3*noise,2.5*echo));}
    public double noise(){return noise;}
    public double echo(){return echo;}
    public int output(){return output;}

    private static void check(boolean b){if(!b)throw new AssertionError();}
    private static AecSamplePolicy prepare(){
        AecSamplePolicy p=new AecSamplePolicy();
        for(int i=0;i<30;i++)check(p.sample(i*20,100,320,-1)==(i==29?Action.PLAY:Action.NONE));
        for(int i=0;i<65;i++)check(p.sample(600+i*20,200,320,7)==(i==64?Action.SPEAK:Action.NONE));
        return p;
    }
    public static void main(String[] args){
        int n=0;
        AecSamplePolicy p=prepare();
        check(p.output()==7&&p.noise()==100&&p.echo()==200&&p.threshold()==600);n++;
        for(int i=0;i<100;i++)check(p.sample(1900+i*20,200,320,7)==Action.NONE);n++;
        for(int i=0;i<8;i++)check(p.sample(3900+i*20,1200,320,7)==(i==7?Action.PASS:Action.NONE));n++;
        p=prepare();for(int i=0;i<7;i++)check(p.sample(1900+i*20,1200,320,7)==Action.NONE);check(p.sample(2040,0,320,7)==Action.NONE);n++;
        p=prepare();for(int i=0;i<20;i++)check(p.sample(1900+i*100,1200,320,7)==Action.NONE);n++;
        p=prepare();for(int i=0;i<20;i++)check(p.sample(1900,1200,320,7)==Action.NONE);n++;
        p=prepare();check(p.sample(1900,1200,320,8)==Action.FAIL);n++;
        p=prepare();check(p.sample(1900,Double.NaN,320,7)==Action.FAIL);n++;
        p=prepare();check(p.sample(1900,1200,100,7)==Action.FAIL);n++;
        p=new AecSamplePolicy();for(int i=0;i<30;i++)check(p.sample(i*20,0,320,-1)==(i==29?Action.FAIL:Action.NONE));n++;
        p=new AecSamplePolicy();for(int i=0;i<30;i++)check(p.sample(i*20,2000,320,-1)==(i==29?Action.FAIL:Action.NONE));n++;
        p=new AecSamplePolicy();check(p.sample(0,100,320,7)==Action.FAIL);n++;
        p=prepare();check(p.sample(1900,1200,320,-2)==Action.FAIL);n++;
        System.out.println("AEC_SAMPLE_POLICY="+n+"/"+n+" PASS");
    }
}
