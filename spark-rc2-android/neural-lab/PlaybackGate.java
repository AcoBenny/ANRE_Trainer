package ro.spark.memory.neural.lab;

import java.util.concurrent.atomic.AtomicBoolean;

/** Serial session ownership; a cancelled ticket can never start playback. */
public final class PlaybackGate {
    public enum Outcome { DONE, CANCELLED, OFFER_ANDROID, ERROR_AFTER_PLAY }
    public interface Sink { void stop(); }
    public static final class Ticket {
        final AtomicBoolean cancelled = new AtomicBoolean(false);
        private boolean started;
        private Sink sink;
        public AtomicBoolean token() { return cancelled; }
    }
    private Ticket active;
    private boolean closed;
    public synchronized Ticket begin() {
        if (closed || active != null) return null;
        active = new Ticket();
        return active;
    }
    public synchronized boolean start(Ticket t, Sink sink, Runnable play) {
        if (t == null || t != active || t.cancelled.get() || t.started || closed) return false;
        t.sink = sink;
        t.started = true; // even a failed start has an uncertain audible effect
        play.run();
        return true;
    }
    public synchronized void stop() {
        stop(active);
    }
    public synchronized void stop(Ticket t) {
        if (t == null || t != active || t.cancelled.getAndSet(true)) return;
        if (t.sink != null) t.sink.stop();
    }
    public synchronized void close() {
        closed = true;
        stop();
    }
    public synchronized Outcome finish(Ticket t, boolean drained) {
        if (t == null || t != active) return Outcome.CANCELLED;
        active = null;
        if (t.cancelled.get() || closed) return Outcome.CANCELLED;
        if (drained && t.started) return Outcome.DONE;
        return t.started ? Outcome.ERROR_AFTER_PLAY : Outcome.OFFER_ANDROID;
    }
}
