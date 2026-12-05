package ro.spark.memory.neural.lab;
import java.util.concurrent.atomic.AtomicBoolean;
public final class WarmEngineTest {
    static int checks;
    static void ok(boolean b) { if (!b) throw new AssertionError(checks); checks++; }
    static void deny(Runnable r) { try {r.run();throw new AssertionError("accepted");}catch(IllegalStateException expected){checks++;} }
    public static void main(String[] args) throws Exception {
        int[] creates={0}, releases={0};
        WarmEngine<Object> w=new WarmEngine<>(()->{creates[0]++;return new Object();},x->releases[0]++);
        WarmEngine.Lease<Object> a=w.acquire(), b=w.acquire();
        ok(a.cold);ok(a.loadNanos>=0);ok(!b.cold);ok(b.loadNanos==0);ok(a.value==b.value);ok(creates[0]==1);
        AtomicBoolean rejected=new AtomicBoolean();
        Thread wrong=new Thread(()->{try{w.evict();}catch(IllegalStateException e){rejected.set(true);}});wrong.start();wrong.join();
        ok(rejected.get());ok(releases[0]==0);w.evict();ok(releases[0]==1);w.evict();ok(releases[0]==1);
        WarmEngine.Lease<Object> c=w.acquire();ok(c.cold);ok(c.value!=a.value);ok(creates[0]==2);
        w.close();ok(releases[0]==2);w.close();ok(releases[0]==2);deny(()->w.acquire());
        int[] attempt={0};WarmEngine<Object> retry=new WarmEngine<>(()->{if(++attempt[0]==1)throw new IllegalStateException();return new Object();},x->{});
        deny(()->retry.acquire());ok(retry.acquire().cold);ok(attempt[0]==2);retry.close();
        WarmEngine<Object> nullFactory=new WarmEngine<>(()->null,x->{});deny(()->nullFactory.acquire());nullFactory.close();
        int[] count={0};WarmEngine<Object> releaseFailure=new WarmEngine<>(Object::new,x->{count[0]++;throw new IllegalStateException();});
        Object old=releaseFailure.acquire().value;deny(releaseFailure::evict);ok(releaseFailure.acquire().value!=old);deny(releaseFailure::close);deny(()->releaseFailure.acquire());ok(count[0]==2);
        System.out.println("WARM_ENGINE="+checks+"/"+checks+" PASS");
    }
}
