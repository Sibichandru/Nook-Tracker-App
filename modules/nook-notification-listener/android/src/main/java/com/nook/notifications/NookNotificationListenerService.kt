package com.nook.notifications

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Captures notifications from allowlisted banking/payment apps and appends a
 * single JSON object per line to `<filesDir>/pending-notifications.jsonl`,
 * up to {@link MAX_QUEUE_BYTES}; past that, new captures are dropped until JS
 * drains the queue.
 *
 * Also writes connected/disconnected events and, while capture is on, each
 * received notification's allowlist decision to `<filesDir>/listener-debug.log`
 * — package names and decisions only, never notification text. That file is
 * surfaced in the app so the user can see capture activity without plugging
 * into a laptop for `adb logcat`.
 *
 * The JS side drains the JSONL queue on app foreground (iter 34). We deliberately
 * keep this service dumb — no parsing, no SQLite, no IPC. Allowlist filtering,
 * plus a digit-and-currency check ({@link AMOUNT_HINT_RE}), is the one piece of
 * intelligence here because it drops the vast majority of unrelated
 * notifications before any disk write happens.
 *
 * Allowlist source of truth:
 *   - JS writes `<filesDir>/allowlist.json` (a JSON array of package strings)
 *     with exactly what the user has consented to: `[]` while capture is off.
 *   - This service reads that file with mtime-based cache invalidation, so a
 *     change in JS takes effect on the very next notification.
 *   - A missing, empty or unreadable file means capture is off: the service
 *     returns before reading, logging or writing anything.
 */
class NookNotificationListenerService : NotificationListenerService() {
  companion object {
    private const val TAG = "NookListener"
    private const val QUEUE_FILENAME = "pending-notifications.jsonl"
    private const val DEBUG_LOG_FILENAME = "listener-debug.log"
    private const val ALLOWLIST_FILENAME = "allowlist.json"
    private const val MAX_DEBUG_LOG_BYTES = 64 * 1024 // 64 KB rolling cap
    private const val MAX_QUEUE_BYTES = 256 * 1024 // stop appending past this

    private val QUEUE_LOCK = Any()
    private val DEBUG_LOCK = Any()
    private val ALLOWLIST_LOCK = Any()

    /**
     * The currency tokens AMOUNT_RE in lib/notifications/parser.ts requires
     * (the lookbehind is JS's ASCII `\b`). Keep the two in step: text without a
     * digit and one of these can never become a transaction, so it is not queued.
     */
    private val AMOUNT_HINT_RE = Regex("(?<![A-Za-z0-9_])(?:rs|inr)|₹", RegexOption.IGNORE_CASE)

    /**
     * Whether Android currently has us bound. Read from the JS bridge so the
     * app can tell "permission granted" (a Settings.Secure row) apart from
     * "actually receiving notifications" — on aggressive OEM ROMs the first can
     * be true while the second is false, which is the whole reason capture
     * silently dies on some devices.
     */
    @Volatile
    var isConnected: Boolean = false
      private set

    /**
     * Packages we've already logged a `not_allowlisted` line for this service
     * lifetime. Without this, every notification on the device writes a line
     * and the 64 KB rolling cap erases the CONNECTED/DISCONNECTED history —
     * the exact evidence needed to diagnose a dead listener. First sighting per
     * package still gets logged, so package discovery is unaffected.
     */
    private val loggedUnknownPackages = java.util.Collections.newSetFromMap(
      java.util.concurrent.ConcurrentHashMap<String, Boolean>()
    )

    /**
     * Asks Android to re-bind the listener. Safe to call when already bound —
     * the platform ignores a redundant request. Called from JS on foreground
     * whenever permission is granted but {@link isConnected} is false.
     *
     * Named `rebind` rather than `requestRebind` on purpose: an unqualified
     * `requestRebind(...)` inside this companion would resolve to itself and
     * recurse instead of reaching the platform static.
     */
    fun rebind(context: Context) {
      NotificationListenerService.requestRebind(
        ComponentName(context, NookNotificationListenerService::class.java)
      )
    }
  }

  private val timestampFormatter by lazy {
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
  }

  // Cache invalidated by file mtime — hot path is one mtime check + a set lookup.
  @Volatile private var cachedAllowlist: Set<String>? = null
  @Volatile private var cachedAllowlistMtime: Long = -1L

  /**
   * Returns the current allowlist. Reads `<filesDir>/allowlist.json` once and
   * caches the parsed set; reloads only when the file's lastModified changes.
   * Missing, empty or corrupt ⇒ empty set: capture the user hasn't switched
   * on in JS must not happen, even if that means a JS bug stops capture.
   */
  private fun currentAllowlist(): Set<String> {
    val file = File(filesDir, ALLOWLIST_FILENAME)
    if (!file.exists()) {
      // Reset the cache so re-creation of the file is picked up immediately.
      if (cachedAllowlist != null) {
        synchronized(ALLOWLIST_LOCK) {
          cachedAllowlist = null
          cachedAllowlistMtime = -1L
        }
      }
      return emptySet()
    }
    val mtime = file.lastModified()
    val cached = cachedAllowlist
    if (cached != null && mtime == cachedAllowlistMtime) return cached

    return synchronized(ALLOWLIST_LOCK) {
      // Re-check under lock in case another thread populated the cache.
      val recheck = cachedAllowlist
      if (recheck != null && mtime == cachedAllowlistMtime) return@synchronized recheck

      try {
        val text = file.readText(Charsets.UTF_8)
        val arr = JSONArray(text)
        val pkgs = mutableSetOf<String>()
        for (i in 0 until arr.length()) {
          val pkg = arr.optString(i, null)
          if (!pkg.isNullOrBlank()) pkgs.add(pkg)
        }
        cachedAllowlist = pkgs
        cachedAllowlistMtime = mtime
        pkgs
      } catch (e: Exception) {
        Log.e(TAG, "Failed to parse allowlist.json; capturing nothing", e)
        val none = emptySet<String>()
        cachedAllowlist = none
        cachedAllowlistMtime = mtime
        none
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    // Capture off (JS wrote `[]`) or never set up: read, log and write nothing.
    val allowlist = currentAllowlist()
    if (allowlist.isEmpty()) return

    val notification = sbn ?: run {
      appendDebugLog("POSTED sbn=null")
      return
    }
    val pkg = notification.packageName ?: run {
      appendDebugLog("POSTED pkg=null")
      return
    }

    if (pkg !in allowlist) {
      // Log only the first sighting per package — see loggedUnknownPackages.
      if (loggedUnknownPackages.add(pkg)) {
        appendDebugLog("POSTED pkg=$pkg decision=dropped reason=not_allowlisted")
      }
      return
    }

    // A group summary repeats its children, which are captured on their own.
    // Kept when no child is active, since then it is the only copy.
    if (((notification.notification?.flags ?: 0) and Notification.FLAG_GROUP_SUMMARY) != 0 &&
      hasActiveGroupChild(notification)
    ) {
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=group_summary")
      return
    }

    val extras = notification.notification?.extras
    if (extras == null) {
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=no_extras")
      return
    }

    // getCharSequence, not getString: a styled title arrives as a Spannable and
    // getString returns null for it.
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val bodies = listOfNotNull(
      extras.getCharSequence(Notification.EXTRA_BIG_TEXT),
      extras.getCharSequence(Notification.EXTRA_TEXT),
    ).map { it.toString() }.filter { it.isNotBlank() }
    if (bodies.isEmpty()) {
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=blank_body")
      return
    }

    // The expanded text first; the one-line text when only it shows an amount.
    val body = bodies.firstOrNull { hasAmountHint("$title\n$it") } ?: run {
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=no_amount")
      return
    }

    // A queue nobody drains must not grow without bound. Checked after the
    // amount filter so `queue_full` counts only notifications that could have
    // been a transaction — the app shows that count.
    if (File(filesDir, QUEUE_FILENAME).length() > MAX_QUEUE_BYTES) {
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=queue_full")
      return
    }

    val line = try {
      JSONObject().apply {
        put("packageName", pkg)
        put("title", title)
        put("body", body)
        put("postTime", notification.postTime)
      }.toString()
    } catch (e: Exception) {
      Log.e(TAG, "Failed to encode notification JSON", e)
      appendDebugLog("POSTED pkg=$pkg decision=dropped reason=json_error error=${e.message}")
      return
    }

    val accepted = synchronized(QUEUE_LOCK) {
      try {
        FileOutputStream(File(filesDir, QUEUE_FILENAME), true).use { os ->
          os.write((line + "\n").toByteArray(Charsets.UTF_8))
        }
        true
      } catch (e: Exception) {
        Log.e(TAG, "Failed to append notification to queue", e)
        appendDebugLog("POSTED pkg=$pkg decision=dropped reason=write_error error=${e.message}")
        false
      }
    }

    if (accepted) {
      appendDebugLog("POSTED pkg=$pkg decision=accepted")
    }
  }

  private fun hasAmountHint(text: String): Boolean =
    text.any { it.isDigit() } && AMOUNT_HINT_RE.containsMatchIn(text)

  /** Whether another active notification shares this one's group. */
  private fun hasActiveGroupChild(sbn: StatusBarNotification): Boolean = try {
    activeNotifications?.any { it.groupKey == sbn.groupKey && it.key != sbn.key } == true
  } catch (e: Exception) {
    // Not bound (SecurityException) or a binder failure: keep the summary.
    false
  }

  override fun onListenerConnected() {
    Log.d(TAG, "Notification listener connected")
    isConnected = true
    // A fresh binding means a fresh process in most cases, but not always
    // (Android can rebind without tearing us down). Clear the throttle so the
    // first notification from each package after a reconnect is logged again.
    loggedUnknownPackages.clear()
    val size = currentAllowlist().size
    appendDebugLog("CONNECTED allowlist_size=$size")
  }

  /**
   * Android drops the binding on low memory, app updates, and — most relevant
   * here — OEM battery managers. Without asking for it back, capture stops
   * permanently until the user manually toggles Notification Access. That is
   * the failure mode behind "it worked on my other phone".
   */
  override fun onListenerDisconnected() {
    Log.d(TAG, "Notification listener disconnected")
    isConnected = false
    val requested = try {
      rebind(this)
      true
    } catch (e: Exception) {
      Log.e(TAG, "requestRebind failed", e)
      false
    }
    appendDebugLog("DISCONNECTED requested_rebind=${if (requested) 1 else 0}")
  }

  /**
   * Appends a single timestamped line to the debug log, with a rolling size
   * cap so a chatty notification source can't grow the file unbounded. When
   * the file crosses the cap, it's truncated and the new line restarts it.
   */
  private fun appendDebugLog(message: String) {
    val timestamp = timestampFormatter.format(Date())
    val line = "$timestamp $message\n"
    synchronized(DEBUG_LOCK) {
      try {
        val file = File(filesDir, DEBUG_LOG_FILENAME)
        if (file.exists() && file.length() > MAX_DEBUG_LOG_BYTES) {
          file.writeText("$timestamp [LOG_ROLLED]\n")
        }
        FileOutputStream(file, true).use { os ->
          os.write(line.toByteArray(Charsets.UTF_8))
        }
      } catch (e: Exception) {
        Log.e(TAG, "Failed to append debug log", e)
      }
    }
  }
}
