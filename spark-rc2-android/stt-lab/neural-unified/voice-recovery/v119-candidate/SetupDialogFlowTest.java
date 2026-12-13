package ro.spark.memory;

/** Host Java fixture: actual handoff class, simulated Android callback ordering. */
public final class SetupDialogFlowTest {
    private static int n;
    private static void check(boolean ok){if(!ok)throw new AssertionError("case "+(n+1));n++;}
    public static void main(String[] args){
        SetupDialogFlow<Object> f=new SetupDialogFlow<>();
        Object license=new Object(),menu=new Object(),network=new Object(),progress=new Object();
        int[] starts={0};
        check(f.current()==null);
        f.open(license);check(f.current()==license);
        check(f.queue(license,()->f.open(menu)));
        check(f.current()==license); // clicking never opens before dismiss
        check(!f.queue(license,()->{throw new AssertionError();}));
        check(f.dismissed(menu)==null&&f.current()==license);
        Runnable a=f.dismissed(license);check(a!=null&&f.current()==null);a.run();check(f.current()==menu);
        check(f.dismissed(license)==null&&f.current()==menu);
        check(f.queue(menu,()->f.open(network)));
        a=f.dismissed(menu);check(a!=null&&f.current()==null);a.run();check(f.current()==network);
        check(f.queue(network,()->{starts[0]++;f.open(progress);}));
        check(starts[0]==0);a=f.dismissed(network);a.run();check(starts[0]==1&&f.current()==progress);
        check(f.dismissed(network)==null&&starts[0]==1);
        check(f.dismissed(progress)==null&&f.current()==null);
        f.open(menu);check(f.dismissed(menu)==null&&f.current()==null); // cancel/back
        f.open(network);check(f.queue(network,()->starts[0]++));
        check(f.reset()==network&&f.current()==null); // background/close
        f.open(menu);check(f.dismissed(network)==null&&f.current()==menu&&starts[0]==1);
        check(!f.queue(network,()->starts[0]++));
        try{f.open(progress);throw new AssertionError();}catch(IllegalStateException expected){check(f.current()==menu);}
        check(f.reset()==menu&&f.reset()==null);
        check(!f.queue(null,()->starts[0]++)&&f.dismissed(null)==null);
        f.open(menu);check(f.queue(menu,()->f.open(network)));f.dismissed(menu).run();
        check(f.queue(network,()->f.open(license)));f.dismissed(network).run();check(f.current()==license); // neutral license button
        check(f.queue(license,()->f.open(menu)));f.dismissed(license).run();check(f.current()==menu);
        check(f.reset()==menu&&starts[0]==1);
        System.out.println("SETUP_DIALOG_FLOW="+n+"/"+n+" PASS");
    }
}
