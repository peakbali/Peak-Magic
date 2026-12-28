package com.peakbali.peakmagic;

import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import org.json.JSONObject;

/**
 * One saved game in the player's Google Play Games account (src/cloud.ts decides
 * what goes in and out). The text is gzipped: Google allows 3 MB per save.
 */
@CapacitorPlugin(name = "CloudSave")
public class CloudSavePlugin extends Plugin {

    private static final String NAME = "progress";
    private static final int MAX_CONFLICTS = 10;
    private static final int MAX_LINES = 14;
    private static final Pattern GAMES_LINE = Pattern.compile("games|ApiException|GoogleApiManager|sign.?in|authenticat", Pattern.CASE_INSENSITIVE);
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.]+");

    /** Everything waits for Google here, off the main thread, one call at a time. */
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private interface Job {
        JSObject run() throws Exception;
    }

    private void run(PluginCall call, Job job) {
        worker.execute(() -> {
            try {
                call.resolve(job.run());
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
    }

    @PluginMethod
    public void status(PluginCall call) {
        run(call, () -> describe(PlayGames.getGamesSignInClient(getActivity()).isAuthenticated()));
    }

    /** Shows Google's own sign-in. */
    @PluginMethod
    public void signIn(PluginCall call) {
        run(call, () -> describe(PlayGames.getGamesSignInClient(getActivity()).signIn()));
    }

    /**
     * Google refuses a sign-in without telling the app why. The usual cause is a signing
     * key with no credential in Play Console, so the problem log names the keys of the
     * app as it is installed (public fingerprints, the same ones Play Console shows).
     */
    @PluginMethod
    public void about(PluginCall call) {
        run(call, () -> {
            JSObject out = new JSObject();
            out.put("text", "Android " + Build.VERSION.SDK_INT + ", SHA-1 " + fingerprints()
                + ", Play services " + version("com.google.android.gms") + ", Play Games " + version("com.google.android.play.games"));
            return out;
        });
    }

    /**
     * The sign-in only answers yes or no; Google's code writes the reason to the phone's
     * log. An app may read its own lines there (not other apps'), so the last ones about
     * Play Games go to the problem log. E-mail addresses are taken out.
     */
    @PluginMethod
    public void trail(PluginCall call) {
        run(call, () -> {
            StringBuilder out = new StringBuilder("player: ");
            try {
                Tasks.await(PlayGames.getPlayersClient(getActivity()).getCurrentPlayerId(), 10, TimeUnit.SECONDS);
                out.append("found");
            } catch (Exception e) {
                out.append(e.getCause() == null ? e : e.getCause());
            }
            ArrayDeque<String> lines = new ArrayDeque<>();
            Process log = new ProcessBuilder("logcat", "-d", "-v", "brief").redirectErrorStream(true).start();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(log.getInputStream(), StandardCharsets.UTF_8))) {
                for (String line = in.readLine(); line != null; line = in.readLine()) {
                    // debug lines are the phone drawing Google's window: they pushed the real ones out
                    if (!line.matches("^[IWEF]/.*") || !GAMES_LINE.matcher(line).find()) continue;
                    // our own web console lines repeat what the problem log already has
                    if (line.contains("Capacitor") || line.contains("chromium")) continue;
                    String text = EMAIL.matcher(line).replaceAll("(e-mail)");
                    if (text.length() > 260) text = text.substring(0, 260);
                    lines.remove(text);
                    lines.add(text);
                    if (lines.size() > MAX_LINES) lines.poll();
                }
            } finally {
                log.destroy();
            }
            for (String line : lines) out.append('\n').append(line);
            JSObject res = new JSObject();
            res.put("text", out.toString());
            return res;
        });
    }

    private String fingerprints() throws Exception {
        PackageManager pm = getContext().getPackageManager();
        String name = getContext().getPackageName();
        Signature[] certs;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo info = pm.getPackageInfo(name, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo;
            // after a key change this lists the old key first, then the one in use
            certs = info.hasMultipleSigners() ? info.getApkContentsSigners() : info.getSigningCertificateHistory();
        } else {
            certs = pm.getPackageInfo(name, PackageManager.GET_SIGNATURES).signatures;
        }
        StringBuilder all = new StringBuilder();
        for (Signature cert : certs) {
            if (all.length() > 0) all.append(" then ");
            byte[] sha = MessageDigest.getInstance("SHA-1").digest(cert.toByteArray());
            for (int i = 0; i < sha.length; i++) all.append(i == 0 ? "" : ":").append(String.format(Locale.ROOT, "%02X", sha[i]));
        }
        return all.toString();
    }

    private String version(String app) {
        try {
            return getContext().getPackageManager().getPackageInfo(app, 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "not installed";
        }
    }

    private JSObject describe(Task<AuthenticationResult> task) throws Exception {
        JSObject out = new JSObject();
        boolean in = Tasks.await(task).isAuthenticated();
        out.put("signedIn", in);
        if (in) out.put("player", Tasks.await(PlayGames.getPlayersClient(getActivity()).getCurrentPlayerId()));
        PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
        out.put("build", PackageInfoCompat.getLongVersionCode(info));
        return out;
    }

    @PluginMethod
    public void load(PluginCall call) {
        Set<String> mine = new HashSet<>();
        JSArray list = call.getArray("mine", new JSArray());
        for (int i = 0; i < list.length(); i++) mine.add(list.optString(i));
        run(call, () -> {
            SnapshotsClient client = PlayGames.getSnapshotsClient(getActivity());
            boolean conflict = false;
            SnapshotsClient.DataOrConflict<Snapshot> got = open(client);
            for (int i = 0; got.isConflict(); i++) {
                if (i >= MAX_CONFLICTS) throw new IOException("too many save conflicts");
                conflict = true;
                SnapshotsClient.SnapshotConflict c = got.getConflict();
                Snapshot keep = notMine(c.getSnapshot(), c.getConflictingSnapshot(), mine);
                got = Tasks.await(client.resolveConflict(c.getConflictId(), keep));
            }
            Snapshot snap = got.getData();
            String text = read(snap);
            Tasks.await(client.discardAndClose(snap));
            JSObject out = new JSObject();
            out.put("data", text == null ? JSONObject.NULL : text);
            out.put("conflict", conflict);
            return out;
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data");
        String about = call.getString("about", "");
        if (data == null) {
            call.reject("no data");
            return;
        }
        run(call, () -> {
            SnapshotsClient client = PlayGames.getSnapshotsClient(getActivity());
            SnapshotsClient.DataOrConflict<Snapshot> got = open(client);
            // another phone saved at the same moment: the next sync loads both and sorts it out
            if (got.isConflict()) throw new IOException("save conflict");
            Snapshot snap = got.getData();
            byte[] bytes = zip(data);
            if (bytes.length > Tasks.await(client.getMaxDataSize())) {
                Tasks.await(client.discardAndClose(snap));
                throw new IOException("save too big");
            }
            snap.getSnapshotContents().writeBytes(bytes);
            Tasks.await(client.commitAndClose(snap, new SnapshotMetadataChange.Builder().setDescription(about).build()));
            return new JSObject();
        });
    }

    private static SnapshotsClient.DataOrConflict<Snapshot> open(SnapshotsClient client) throws Exception {
        return Tasks.await(client.open(NAME, true, SnapshotsClient.RESOLUTION_POLICY_MANUAL));
    }

    /**
     * Google holds two versions. This phone still has its own in the game's save, so
     * the other phone's must be the one kept. If neither is ours (a reinstall), the newer.
     */
    private static Snapshot notMine(Snapshot a, Snapshot b, Set<String> mine) throws IOException {
        String ta = read(a);
        String tb = read(b);
        if (ta == null) return b;
        if (tb == null) return a;
        boolean aMine = mine.contains(rev(ta));
        boolean bMine = mine.contains(rev(tb));
        if (aMine != bMine) return aMine ? b : a;
        return a.getMetadata().getLastModifiedTimestamp() >= b.getMetadata().getLastModifiedTimestamp() ? a : b;
    }

    private static String rev(String text) {
        try {
            return new JSONObject(text).optString("rev");
        } catch (Exception e) {
            return "";
        }
    }

    /** The saved text, or null for a save nothing was written to yet. */
    private static String read(Snapshot snap) throws IOException {
        byte[] bytes = snap.getSnapshotContents().readFully();
        if (bytes == null || bytes.length == 0) return null;
        try (InputStream in = new GZIPInputStream(new ByteArrayInputStream(bytes))) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n = in.read(buf); n > 0; n = in.read(buf)) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static byte[] zip(String text) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
            gz.write(text.getBytes(StandardCharsets.UTF_8));
        }
        return out.toByteArray();
    }
}
