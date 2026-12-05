package ro.spark.memory.neural.lab;

public final class PlaybackGateTest {
    static int checks;
    static void check(boolean ok) { if (!ok) throw new AssertionError(checks); checks++; }
    public static void main(String[] args) {
        PlaybackGate g = new PlaybackGate();
        int[] plays = {0}, stops = {0};
        PlaybackGate.Sink sink = () -> stops[0]++;
        Runnable play = () -> plays[0]++;
        PlaybackGate.Ticket a = g.begin();
        check(a != null); check(g.begin() == null);
        g.stop(); check(a.token().get()); check(!g.start(a, sink, play));
        check(plays[0] == 0); check(g.begin() == null);
        check(g.finish(a, false) == PlaybackGate.Outcome.CANCELLED);
        PlaybackGate.Ticket b = g.begin(); check(b != null);
        g.stop(a); check(!b.token().get());
        check(!g.start(a, sink, play)); check(g.start(b, sink, play));
        check(!g.start(b, sink, play)); check(plays[0] == 1);
        g.stop(); g.stop(); check(stops[0] == 1);
        check(g.finish(b, true) == PlaybackGate.Outcome.CANCELLED);
        PlaybackGate.Ticket c = g.begin();
        check(g.finish(c, false) == PlaybackGate.Outcome.OFFER_ANDROID);
        PlaybackGate.Ticket d = g.begin(); check(g.start(d, sink, play));
        check(g.finish(d, false) == PlaybackGate.Outcome.ERROR_AFTER_PLAY);
        PlaybackGate.Ticket e = g.begin(); check(g.start(e, sink, play));
        check(g.finish(e, true) == PlaybackGate.Outcome.DONE);
        PlaybackGate.Ticket f = g.begin();
        try { g.start(f, sink, () -> {throw new IllegalStateException();}); throw new AssertionError(); }
        catch (IllegalStateException expected) {check(g.finish(f, false) == PlaybackGate.Outcome.ERROR_AFTER_PLAY);}
        PlaybackGate.Ticket h = g.begin(); check(g.start(h, sink, play));
        g.close(); check(stops[0] == 2); check(g.begin() == null);
        check(g.finish(h, true) == PlaybackGate.Outcome.CANCELLED);
        check(g.finish(a, true) == PlaybackGate.Outcome.CANCELLED);
        System.out.println("PLAYBACK_GATE=" + checks + "/" + checks + " PASS");
    }
}
