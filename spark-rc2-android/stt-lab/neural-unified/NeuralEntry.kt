package ro.spark.memory.neural.lab

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.os.Handler
import android.os.Looper
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Optional lab adapter. Never enabled by default; host must supply an admitted
 * build, foreground lifecycle, and a user-visible explicit selection.
 * No document URI or arbitrary path is accepted from JavaScript.
 */
class NeuralEntry(private val host: Activity,
                  private val state: (String) -> Unit,
                  private val onReady: () -> Unit,
                  private val admitted: Boolean) {
    companion object { const val REQUEST_MODEL = 170 }
    private val store = ModelStore.production(File(host.filesDir,"neural-models"))
    private val io = Executors.newSingleThreadExecutor()
    private val ui = Handler(Looper.getMainLooper())
    private var worker: NeuralPlaybackWorker? = null
    private var closed = false
    private var foreground = false
    private var pending = false
    private var epoch = 0L
    private var cancellation = AtomicBoolean(false)
    // All public methods except the internal IO job must run on the main thread.
    fun setForeground(value: Boolean) {
        foreground = value
        worker?.setForeground(value)
    }
    fun ready(): Boolean = admitted && !closed && worker != null
    fun allowed(): Boolean = admitted && !closed
    fun restoreModel() {
        if (closed || !foreground || !admitted || pending || worker != null) return
        val token = AtomicBoolean(false)
        cancellation = token
        val generation = ++epoch
        pending = true
        state("Verific modelul instalat…")
        io.execute {
            try {
                val verified = store.verified(ModelStore.Cancel { token.get() })
                ui.post {
                    if (!closed && epoch == generation && !token.get()) {
                        pending = false
                        val next = NeuralPlaybackWorker(host, SupertonicProbe(verified))
                        worker = next
                        next.setForeground(foreground)
                        state("Model verificat. Alege explicit Supertonic 3.")
                        onReady()
                    }
                }
            } catch (_: Exception) {
                ui.post { if (!closed && epoch == generation) { pending = false; state("Nu există un model instalat valid. Alege folderul modelului.") } }
            }
        }
    }
    fun chooseModel() {
        if (closed || !foreground || !admitted || pending || worker != null) return
        AlertDialog.Builder(host)
            .setTitle("Model vocal experimental")
            .setMessage("Alege folderul extras Supertonic 3 INT8. Modelul este supus OpenRAIL-M. Vocea este generată de AI. Nu se descarcă nimic automat. Consultă licența originală și restricțiile înainte de utilizare.")
            .setNegativeButton("Anulează",null)
            .setPositiveButton("Am citit licența; alege folderul") { _,_ ->
                if (!closed && foreground && !pending) {
                    pending = true
                    try { host.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQUEST_MODEL) }
                    catch (_: RuntimeException) { pending = false; state("Selector indisponibil") }
                }
            }.show()
    }
    fun result(request: Int, result: Int, data: Intent?): Boolean {
        if (request != REQUEST_MODEL) return false
        if (!pending || closed) return true
        pending = false
        if (result != Activity.RESULT_OK || data?.data == null) return true
        val uri = data.data!!
        val token = AtomicBoolean(false)
        cancellation = token
        val generation = ++epoch
        pending = true
        state("Verific modelul local…")
        io.execute {
            try {
                val dir = store.install(treeSource(uri), ModelStore.Cancel { token.get() })
                val verified = store.verified(ModelStore.Cancel { token.get() })
                require(dir == verified)
                ui.post {
                    if (!closed && epoch == generation && !token.get()) {
                        pending = false
                        // Construction is lazy: no native inference until explicit speak.
                        val next = NeuralPlaybackWorker(host, SupertonicProbe(verified))
                        worker = next
                        next.setForeground(foreground)
                        state("Model verificat. Alege explicit Supertonic 3.")
                        onReady()
                    }
                }
            } catch (_: Exception) {
                ui.post { if (!closed && epoch == generation) { pending = false; state("Import refuzat. Verifică fișierele și SHA-256.") } }
            }
        }
        return true
    }
    private fun treeSource(uri: Uri): ModelStore.Source {
        val cr = host.contentResolver
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(uri, DocumentsContract.getTreeDocumentId(uri))
        val names = mutableMapOf<String,Uri>()
        val cols = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE)
        val cursor = cr.query(children, cols, null, null, null) ?: throw IOException("Folder unreadable")
        cursor.use { c ->
            while (c.moveToNext()) {
                val name = c.getString(1) ?: continue
                if (name !in store.names()) continue
                if (c.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR || names.containsKey(name))
                    throw IOException("Ambiguous model document")
                names[name] = DocumentsContract.buildDocumentUriUsingTree(uri,c.getString(0))
            }
        }
        if (names.keys != store.names()) throw IOException("Model files missing")
        return ModelStore.Source { name -> cr.openInputStream(names[name] ?: throw IOException("Unknown document"))
            ?: throw IOException("Cannot read document") }
    }
    fun speak(id: String, text: String, rate: Float, callback: (String,PlaybackGate.Outcome)->Unit): Boolean {
        if (!ready() || !foreground) return false
        return worker?.submit(id,text,0,rate,callback) ?: false
    }
    // Wait for the worker-owned native lease to be evicted before allowing microphone capture.
    fun quiesce(done: (Boolean)->Unit) {
        if (closed) { done(false); return }
        val current = worker
        if (current == null) done(true) else current.quiesce(done)
    }
    fun stop() { worker?.stop() }
    fun close() {
        if (closed) return
        closed = true
        epoch++
        cancellation.set(true)
        worker?.close()
        worker = null
        io.shutdown()
    }
}
