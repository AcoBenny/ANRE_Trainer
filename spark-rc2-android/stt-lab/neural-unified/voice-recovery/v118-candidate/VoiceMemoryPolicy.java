package ro.spark.memory.neural.lab;

/** Admission before capture/inference, not a measured native memory bound. */
public final class VoiceMemoryPolicy {
    public static final long MIB=1024L*1024L;
    public static final long STANDARD=3072*MIB, PILOT=1536*MIB, RESERVE=1024*MIB, ABORT_RESERVE=256*MIB;
    public enum Mode { BLOCKED, STANDARD, ECONOMY_TRIAL }
    private static boolean valid(long avail,long threshold,long total){return total>0&&threshold>0&&avail>=0&&avail<=total&&threshold<total;}
    public static Mode admit(long avail,long threshold,long total,boolean low,boolean trialConsent){
        if(!valid(avail,threshold,total)||low||avail-threshold<RESERVE)return Mode.BLOCKED;
        if(avail>=STANDARD)return Mode.STANDARD;
        return trialConsent&&avail>=PILOT?Mode.ECONOMY_TRIAL:Mode.BLOCKED;
    }
    public static boolean pressure(long avail,long threshold,long total,boolean low){
        return !valid(avail,threshold,total)||low||avail-threshold<ABORT_RESERVE;
    }
    private static int n;
    private static void check(boolean b){if(!b)throw new AssertionError("case "+(n+1));n++;}
    private static Mode m(long a,long t,boolean low,boolean consent){return admit(a*MIB,t*MIB,6144*MIB,low,consent);}
    public static void main(String[] args){
        check(m(1755,512,false,false)==Mode.BLOCKED);
        check(m(1755,512,false,true)==Mode.ECONOMY_TRIAL);
        check(m(1755,800,false,true)==Mode.BLOCKED);
        check(m(1755,512,true,true)==Mode.BLOCKED);
        check(m(1535,400,false,true)==Mode.BLOCKED);
        check(m(1536,512,false,true)==Mode.ECONOMY_TRIAL);
        check(m(1536,513,false,true)==Mode.BLOCKED);
        check(m(3072,512,false,false)==Mode.STANDARD);
        check(m(3071,512,false,false)==Mode.BLOCKED);
        check(m(3071,512,false,true)==Mode.ECONOMY_TRIAL);
        check(m(3072,2200,false,true)==Mode.BLOCKED);
        check(m(4096,0,false,true)==Mode.BLOCKED);
        check(m(7000,512,false,true)==Mode.BLOCKED);
        check(m(-1,512,false,true)==Mode.BLOCKED);
        check(pressure(767*MIB,512*MIB,6144*MIB,false));
        check(!pressure(768*MIB,512*MIB,6144*MIB,false));
        check(pressure(4096*MIB,512*MIB,6144*MIB,true));
        check(pressure(4096*MIB,0,6144*MIB,false));
        check(pressure(100*MIB,512*MIB,6144*MIB,false));
        check(admit(Long.MAX_VALUE,512*MIB,6144*MIB,false,true)==Mode.BLOCKED);
        System.out.println("VOICE_MEMORY_POLICY="+n+"/"+n+" PASS");
    }
}
