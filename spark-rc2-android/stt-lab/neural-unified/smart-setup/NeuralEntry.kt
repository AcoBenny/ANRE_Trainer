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
    private var licenseAccepted = false
    private fun savedAcceptance(): Boolean = host.getSharedPreferences("spark-voice-setup",0).getString("accepted-model-license", "") == "0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f"
    fun canConfigure(): Boolean = !closed && !pending && licenseDialog == null
    fun restoreSetup() { if (savedAcceptance()) { licenseAccepted=true; restoreModel() } }
    private var licenseDialog: AlertDialog? = null
    // All public methods except the internal IO job must run on the main thread.
    fun setForeground(value: Boolean) {
        foreground = value
        if (!value) licenseDialog?.dismiss()
        worker?.setForeground(value)
    }
    fun ready(): Boolean = admitted && licenseAccepted && !closed && worker != null
    fun allowed(): Boolean = admitted && !closed
    fun restoreModel() {
        if (closed || !foreground || !admitted || pending || worker != null) return
        if (!licenseAccepted && savedAcceptance()) licenseAccepted=true
        if (!licenseAccepted) { confirmLicense { restoreModel() }; return }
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
    private fun confirmLicense(next: ()->Unit) {
        if (closed || !foreground || !admitted || pending || licenseDialog != null) return
        val license = try {
            val b = host.assets.open("neural-notices/supertonic-original.txt").use { it.readBytes() }
            val digest = java.security.MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it.toInt() and 255) }
            require(b.size == 15007 && digest == "0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f")
            String(b, Charsets.UTF_8)
        } catch (_: Exception) {
            state("Licența originală nu este disponibilă sau nu corespunde. Motorul rămâne oprit.")
            return
        }
        val dialog = AlertDialog.Builder(host)
            .setTitle("Supertonic 3 INT8 • test experimental")
            .setMessage("Voce generată de AI. Test local, nu o validare ANRE. Citește licența originală și restricțiile de utilizare. Modelul se obține separat.\n\n" + license)
            .setNegativeButton("Renunță",null)
            .setPositiveButton("Am citit și accept") { _,_ ->
                if (!closed && foreground && !pending) { if (host.getSharedPreferences("spark-voice-setup",0).edit().putString("accepted-model-license","0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f").commit()) { licenseAccepted=true; next() } }
            }.create()
        licenseDialog=dialog
        dialog.setOnDismissListener { licenseDialog=null }
        dialog.show()
    }
    fun chooseModel() {
        if (closed || !foreground || !admitted || pending || worker != null) return
        if (!licenseAccepted) { confirmLicense { chooseModel() }; return }
        pending = true
        try { host.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQUEST_MODEL) }
        catch (_: RuntimeException) { pending = false; state("Selector indisponibil") }
    }
    fun result(request: Int, result: Int, data: Intent?): Boolean {
        if (request != REQUEST_MODEL) return false
        if (!pending || closed || !licenseAccepted) return true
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
        licenseDialog?.dismiss()
        epoch++
        cancellation.set(true)
        worker?.close()
        worker = null
        io.shutdown()
    }
}
