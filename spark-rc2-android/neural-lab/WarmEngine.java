package ro.spark.memory.neural.lab;

/** A single native resource, confined to its serial worker thread. */
public final class WarmEngine<T> {
    public interface Factory<T> { T create(); }
    public interface Releaser<T> { void release(T value); }
    public static final class Lease<T> {
        public final T value;
        public final boolean cold;
        public final long loadNanos;
        Lease(T value, boolean cold, long loadNanos) {
            this.value=value; this.cold=cold; this.loadNanos=loadNanos;
        }
    }
    private final Factory<T> factory;
    private final Releaser<T> releaser;
    private Thread owner;
    private T value;
    private boolean closed;
    public WarmEngine(Factory<T> factory, Releaser<T> releaser) {
        this.factory=factory; this.releaser=releaser;
    }
    private void checkOwner() {
        if (owner == null) owner=Thread.currentThread();
        if (owner != Thread.currentThread()) throw new IllegalStateException("Wrong worker thread");
    }
    public Lease<T> acquire() {
        checkOwner();
        if (closed) throw new IllegalStateException("Engine closed");
        if (value != null) return new Lease<>(value,false,0);
        long start=System.nanoTime();
        T next=factory.create();
        if (next == null) throw new IllegalStateException("Engine creation failed");
        value=next;
        return new Lease<>(value,true,System.nanoTime()-start);
    }
    public void evict() {
        checkOwner();
        T previous=value;
        value=null;
        if (previous != null) releaser.release(previous);
    }
    public void close() {
        checkOwner();
        closed=true;
        evict();
    }
}
