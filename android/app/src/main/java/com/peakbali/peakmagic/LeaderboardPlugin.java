package com.peakbali.peakmagic;

import android.app.Activity;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.LeaderboardsClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.tasks.Tasks;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The COIN leaderboard in Google Play Games (src/leaderboard.ts). Signing in is CloudSavePlugin's job. */
@CapacitorPlugin(name = "Leaderboard")
public class LeaderboardPlugin extends Plugin {

    private static final int REQUEST = 9004;

    /** Everything waits for Google here, off the main thread, one call at a time. */
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private interface Job {
        void run(LeaderboardsClient client, Activity activity, String id) throws Exception;
    }

    /** Answers ok = false when the player isn't signed in. */
    private void run(PluginCall call, Job job) {
        String id = call.getString("id", "");
        worker.execute(() -> {
            try {
                Activity activity = getActivity();
                boolean in = Tasks.await(PlayGames.getGamesSignInClient(activity).isAuthenticated()).isAuthenticated();
                if (in) job.run(PlayGames.getLeaderboardsClient(activity), activity, id);
                JSObject out = new JSObject();
                out.put("ok", in);
                call.resolve(out);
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
    public void submit(PluginCall call) {
        // a JavaScript number arrives as an Integer or a Double, depending on its size
        double score = call.getData().optDouble("score", 0);
        run(call, (client, activity, id) -> Tasks.await(client.submitScoreImmediate(id, (long) score)));
    }

    /** Google's own ranking page. ForResult (though it returns nothing) is how Google knows which app asks. */
    @PluginMethod
    public void show(PluginCall call) {
        run(call, (client, activity, id) -> {
            Intent page = Tasks.await(client.getLeaderboardIntent(id));
            activity.runOnUiThread(() -> activity.startActivityForResult(page, REQUEST));
        });
    }
}
