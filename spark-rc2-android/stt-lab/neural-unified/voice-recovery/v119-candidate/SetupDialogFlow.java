package ro.spark.memory;

/** Main-thread-only handoff. An action belongs to exactly one dismissed dialog. */
final class SetupDialogFlow<T> {
    private T owner;
    private Runnable pending;
    T current(){return owner;}
    void open(T value){
        if(value==null||owner!=null)throw new IllegalStateException("Dialog already active");
        owner=value;pending=null;
    }
    boolean queue(Object value,Runnable next){
        if(value==null||value!=owner||next==null||pending!=null)return false;
        pending=next;return true;
    }
    Runnable dismissed(Object value){
        if(value==null||value!=owner)return null;
        Runnable next=pending;owner=null;pending=null;return next;
    }
    T reset(){T old=owner;owner=null;pending=null;return old;}
}
