package ro.spark.memory.neural.lab

import com.k2fsa.sherpa.onnx.*
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Experimental direct backend, deliberately outside app/src.
 * Caller must first verify pinned AAR/model bytes and qualify native runtime.
 * This class does not install, play, transmit or log audio. Call only on a worker.
 */
class SupertonicProbe(private val modelDirectory: File) {
    data class Result(val samples: FloatArray, val sampleRate: Int,
                      val synthesisMs: Long, val firstCallbackMs: Long?,
                      val cold: Boolean, val loadMs: Long) {
        val realTimeFactor: Double
            get() = synthesisMs / 1000.0 / (samples.size.toDouble() / sampleRate)
    }
    private val busy = AtomicBoolean(false)
    private val warm = WarmEngine<OfflineTts>({ createEngine() }, { it.release() })
    // All cache access belongs to the single serial playback worker.
    fun evict() = warm.evict()
    fun close() = warm.close()
    private fun path(name: String): String {
        val root = modelDirectory.canonicalFile
        val file = File(root, name).canonicalFile
        require(file.parentFile == root && file.isFile && file.length() > 0) {
            "Required local model file absent"
        }
        return file.path
    }
    private fun createEngine(): OfflineTts {
    val supertonic = OfflineTtsSupertonicModelConfig(
        durationPredictor = path("duration_predictor.int8.onnx"),
        textEncoder = path("text_encoder.int8.onnx"),
        vectorEstimator = path("vector_estimator.int8.onnx"),
        vocoder = path("vocoder.int8.onnx"),
        ttsJson = path("tts.json"),
        unicodeIndexer = path("unicode_indexer.bin"),
        voiceStyle = path("voice.bin"))
    return OfflineTts(config = OfflineTtsConfig(
        model = OfflineTtsModelConfig(supertonic = supertonic,
            numThreads = 2, provider = "cpu", debug = false),
        maxNumSentences = 1))
    }
    // A caller-owned cancellation token can be set before or during this call.
    // The native callback may not arrive until a segment finishes. Do not equate
    // this cooperative cancellation with a physical STOP timing guarantee.
    fun synthesize(text: String, speaker: Int, speed: Float,
                   cancel: AtomicBoolean): Result? {
        require(text.isNotBlank() && text.length <= 1000)
        require(speed.isFinite() && speed in 0.7f..1.3f)
        require(speaker >= 0)
        check(busy.compareAndSet(false, true)) { "Probe already running" }
        try {
            if (cancel.get()) return null
            val lease = warm.acquire()
            val active = lease.value
            if (cancel.get()) return null
            require(speaker < active.numSpeakers())
            val cfg = GenerationConfig(sid = speaker, speed = speed,
                numSteps = 8, extra = mapOf("lang" to "ro"))
            val start = System.nanoTime()
            var first: Long? = null
            val result = active.generateWithConfigAndCallback(text, cfg) { chunk ->
                if (cancel.get()) 0 else {
                    if (chunk.isNotEmpty() && first == null)
                        first = (System.nanoTime() - start) / 1_000_000L
                    1
                }
            }
            if (cancel.get()) return null
            require(result.sampleRate in 8000..48000 && result.samples.isNotEmpty())
            require(result.samples.size.toLong() <= result.sampleRate.toLong() * 180L)
            require(result.samples.all { it.isFinite() })
            return Result(result.samples, result.sampleRate,
                (System.nanoTime() - start) / 1_000_000L, first, lease.cold, lease.loadNanos / 1_000_000L)
        } catch (e: RuntimeException) {
            runCatching { warm.evict() }
            throw e
        } catch (e: LinkageError) {
            runCatching { warm.evict() }
            throw e
        } finally {
            busy.set(false)
        }
    }
}
