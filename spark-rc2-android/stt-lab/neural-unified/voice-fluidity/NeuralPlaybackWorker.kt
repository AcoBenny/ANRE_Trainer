package ro.spark.memory.neural.lab

import android.content.Context
import android.app.ActivityManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.util.concurrent.Executors
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.min

/**
 * Lab only: no active app wiring or model/runtime admission.
 * One caller-owned request ID per segment, on-screen opt-in. The caller must
 * enforce foreground eligibility and discard stale callback IDs. The A0 system
 * TTS must be stopped before submit. Never automatically replay after failure.
 */
class NeuralPlaybackWorker(context: Context, private val probe: SupertonicProbe) {
    private val gate = PlaybackGate()
    private val executor = Executors.newSingleThreadScheduledExecutor()
    private val memory = context.applicationContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    private var idle: ScheduledFuture<*>? = null
    private var linkageFailed = false
    private val main = Handler(Looper.getMainLooper())
    private val audio = context.applicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var closed = false
    private var foreground = false

    @Synchronized private fun cancelIdle() { idle?.cancel(false); idle = null }
    @Synchronized private fun scheduleIdle() {
        cancelIdle()
        if (!closed && foreground) idle = executor.schedule({ runCatching { probe.evict() }; Unit }, 30, TimeUnit.SECONDS)
    }
    private fun hasHeadroom(): Boolean {
        val info = ActivityManager.MemoryInfo()
        memory.getMemoryInfo(info)
        return !info.lowMemory && info.availMem - info.threshold >= 512L * 1024L * 1024L
    }

    @Synchronized fun setForeground(value: Boolean) {
        foreground = value
        if (!value && !closed) {
            gate.stop()
            cancelIdle()
            executor.execute { runCatching { probe.evict() } }
        }
    }

    @Synchronized fun submit(id: String, text: String, speaker: Int, speed: Float,
                             onResult: (String, PlaybackGate.Outcome) -> Unit): Boolean {
        if (closed || !foreground || id.isBlank() || id.length > 100 ||
            text.isBlank() || text.length > 1000 || speaker < 0 ||
            !speed.isFinite() || speed !in 0.7f..1.3f) return false
        val ticket = gate.begin() ?: return false
        cancelIdle()
        executor.execute {
            // Single inference producer; one bounded lookahead chunk while playback drains.
            val queue=ArrayBlockingQueue<SupertonicProbe.Result>(1)
            val finished=AtomicBoolean(false)
            val failed=AtomicBoolean(false)
            val drained=AtomicBoolean(false)
            val requestedAt=SystemClock.elapsedRealtime()
            val playback=Thread {
                var sink:PcmSink?=null
                var hasFocus=false
                var rate=0
                var previousDrain=0L
                val focusListener=AudioManager.OnAudioFocusChangeListener { change -> if(change<0)gate.stop(ticket) }
                try {
                    while(!ticket.token().get()&&!failed.get()){
                        val chunk=queue.poll(50,TimeUnit.MILLISECONDS)
                        if(chunk==null){if(finished.get()&&queue.isEmpty()){drained.set(sink!=null);break};continue}
                        if(sink==null){
                            rate=chunk.sampleRate
                            val current=PcmSink(rate);sink=current
                            hasFocus=audio.requestAudioFocus(focusListener,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED
                            if(!hasFocus||!gate.start(ticket,current,Runnable{current.play()})){failed.set(true);break}
                        }
                        val writeAt=SystemClock.elapsedRealtime()
                        if(previousDrain==0L)android.util.Log.d("SparkVoicePerf","firstPcmWriteMs="+(writeAt-requestedAt))
                        else android.util.Log.d("SparkVoicePerf","interSegmentGapMs="+(writeAt-previousDrain))
                        if(chunk.sampleRate!=rate||!sink!!.writeAndDrain(chunk.samples,ticket.token())){failed.set(true);break}
                        previousDrain=SystemClock.elapsedRealtime()
                    }
                }catch(_:Exception){failed.set(true)}
                finally{
                    // A consumer exit, including an unexpected Error, cannot strand the producer on a full queue.
                    if(!drained.get())failed.set(true)
                    try{sink?.dispose()}finally{if(hasFocus)runCatching{audio.abandonAudioFocus(focusListener)}}
                }
            }
            playback.name="spark-pcm"
            playback.start()
            try {
                if(linkageFailed||!hasHeadroom()){runCatching{probe.evict()};failed.set(true)}
                else for(part in NarrationSegments.split(text)){
                    if(ticket.token().get()||failed.get())break
                    val chunk=probe.synthesize(part,speaker,speed,ticket.token())
                    if(chunk==null||chunk.samples.size.toLong()>chunk.sampleRate.toLong()*30L){failed.set(true);break}
                    android.util.Log.d("SparkVoicePerf","synthesisMs="+chunk.synthesisMs+" loadMs="+chunk.loadMs+" rtf="+chunk.realTimeFactor)
                    while(!ticket.token().get()&&!failed.get()&&!queue.offer(chunk,50,TimeUnit.MILLISECONDS)){}
                }
            }catch(_:RuntimeException){failed.set(true)}
            catch(_:InterruptedException){failed.set(true)}
            catch(_:LinkageError){linkageFailed=true;failed.set(true);runCatching{probe.evict()}}
            finally{
                finished.set(true)
                // No next request/eviction until both producer and PCM consumer have finished.
                var interrupted=false
                while(playback.isAlive){try{playback.join(100)}catch(_:InterruptedException){interrupted=true;gate.stop(ticket)}}
                queue.clear()
                scheduleIdle()
                val outcome=gate.finish(ticket,drained.get()&&!failed.get())
                main.post{onResult(id,outcome)}
                if(interrupted)Thread.currentThread().interrupt()
            }
        }
        return true
    }

    @Synchronized fun quiesce(done: (Boolean)->Unit) {
        if (closed) { done(false); return }
        gate.stop()
        cancelIdle()
        // Serial executor: any in-flight synthesis/playback finishes its cleanup first.
        executor.execute {
            val released = runCatching { probe.evict() }.isSuccess
            main.post { done(released) }
        }
    }

    fun stop() = gate.stop()

    @Synchronized fun close() {
        if (closed) return
        closed = true
        foreground = false
        gate.close()
        cancelIdle()
        executor.execute { runCatching { probe.close() } }
        executor.shutdown()
    }
}

/** Worker owns release; STOP only mutes/flushes. All writes are nonblocking. */
private class PcmSink(private val rate: Int) : PlaybackGate.Sink {
    private val track: AudioTrack
    private var stopped = false
    private var disposed = false
    private var submittedFrames=0L

    init {
        require(rate in 8000..48000)
        val minBytes = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT)
        require(minBytes > 0 && minBytes <= rate * 4)
        val candidate = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(maxOf(minBytes, rate / 5 * 2))
            .setTransferMode(AudioTrack.MODE_STREAM).build()
        if (candidate.state != AudioTrack.STATE_INITIALIZED) {
            candidate.release()
            error("AudioTrack not initialized")
        }
        track = candidate
    }

    @Synchronized fun play() {
        check(!stopped && !disposed)
        track.play()
    }

    @Synchronized private fun write(pcm: ShortArray, offset: Int, count: Int): Int {
        if (stopped || disposed) return -1
        return track.write(pcm, offset, count, AudioTrack.WRITE_NON_BLOCKING)
    }

    @Synchronized private fun played(): Long {
        if (stopped || disposed) return -1L
        return track.playbackHeadPosition.toLong() and 0xffffffffL
    }

    override fun stop() = synchronized(this) {
        if (!stopped && !disposed) {
            stopped = true
            runCatching { track.pause() }
            runCatching { track.flush() }
        }
    }

    @Synchronized fun dispose() {
        if (disposed) return
        stop()
        disposed = true
        runCatching { track.release() }
    }

    fun writeAndDrain(samples: FloatArray, cancel: AtomicBoolean): Boolean {
        require(samples.isNotEmpty() && samples.size.toLong() <= rate.toLong() * 180L)
        val pcm = ShortArray(1024)
        var offset = 0
        val deadline = SystemClock.elapsedRealtime() + samples.size.toLong() * 1000L / rate + 5000L
        while (offset < samples.size) {
            if (cancel.get() || SystemClock.elapsedRealtime() > deadline) return false
            val count = min(pcm.size, samples.size - offset)
            for (i in 0 until count) {
                val v = samples[offset + i]
                require(v.isFinite())
                pcm[i] = (v.coerceIn(-1f, 1f) * 32767f).toInt().toShort()
            }
            val n = write(pcm, 0, count)
            if (n < 0 || n > count) return false
            if (n == 0) Thread.sleep(5) else offset += n
        }
        submittedFrames+=samples.size.toLong()
        // "done" means playback head actually reached all frames, not merely queued.
        while (!cancel.get() && SystemClock.elapsedRealtime() <= deadline) {
            val position = played()
            if (position < 0) return false
            if (position >= submittedFrames) return true
            Thread.sleep(5)
        }
        return false
    }
}
