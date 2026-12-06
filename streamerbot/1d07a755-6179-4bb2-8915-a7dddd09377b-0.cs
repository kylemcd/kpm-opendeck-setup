using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using Newtonsoft.Json.Linq;

public class CPHInline
{
    private const string ButtonId = "ZocalDXfgpDxkFW-jQtmv";
    private static readonly string[] CompatibleButtonIds = { ButtonId, "b905dd94-23e7-465a-879f-d8fb2885cbb2", "77aebdee-be0c-4c32-88e8-e609292ef2ce", "514b4e16-8897-4aae-ad9f-6620eb03fec4", "db870ac3-17e6-4dac-a0cc-338295a0dba1" };
    private const string YouTubeOutputName = "aitum_multi_output_YouTube Output";
    private static readonly string YouTubeChannelId = Environment.GetEnvironmentVariable("KPM_YOUTUBE_CHANNEL_ID") ?? "";
    private static readonly string YouTubeStudioUrl = "https://studio.youtube.com/channel/" + YouTubeChannelId + "/livestreaming";
    private static readonly string FirefoxPath = Environment.GetEnvironmentVariable("KPM_FIREFOX_EXE") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Mozilla Firefox", "firefox.exe");
    private string previousError = "";
    private static int streamChangeInProgress;
    private string previousArtwork = "";
    private DateTime previousArtworkSent = DateTime.MinValue;
    private bool? twitchBroadcastLive;
    private DateTime twitchBroadcastChecked = DateTime.MinValue;
    private bool twitchEventsDisconnected;

    // Stream Deck presses toggle both outputs; scheduled executions only read status.
    public bool Execute()
    {
        UpdateTwitchBroadcastEvent();
        string pressedButtonId;
        bool toggleRequested = CPH.TryGetArg("sdButtonId", out pressedButtonId)
            && Array.IndexOf(CompatibleButtonIds, pressedButtonId) >= 0;
        bool ownsStreamChange = false;
        // Keep scheduled refreshes from replacing WAIT during a start or stop operation.
        if (!toggleRequested && Volatile.Read(ref streamChangeInProgress) != 0)
            return true;
        try
        {
            if (!CPH.ObsIsConnected())
            {
                ShowStreamStatus("OFFLINE", "OFFLINE");
                return false;
            }
            if (toggleRequested)
            {
                ownsStreamChange = Interlocked.CompareExchange(ref streamChangeInProgress, 1, 0) == 0;
                if (!ownsStreamChange)
                    return true;
                if (!ToggleBothStreams())
                    return false;
            }
            UpdateStreamStatus();
            previousError = "";
            return true;
        }
        catch (Exception error)
        {
            ShowStreamStatus("ERROR", "ERROR");
            if (previousError != error.Message)
                CPH.LogError("Twitch YouTube stream control: " + error.Message);
            previousError = error.Message;
            return false;
        }
        finally
        {
            if (ownsStreamChange)
                Interlocked.Exchange(ref streamChangeInProgress, 0);
        }
    }

    private bool ToggleBothStreams()
    {
        JObject twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
        if (twitch["outputActive"] == null)
            throw new InvalidOperationException("OBS did not return Twitch output status for the toggle.");
        JObject youtube = FindYouTubeOutput();
        bool bothRunning = twitch.Value<bool>("outputActive")
            && youtube != null && youtube.Value<bool?>("outputActive") == true;
        return bothRunning ? StopBothStreams() : StartBothStreams();
    }

    private bool StopBothStreams()
    {
        ShowStreamStatus("STOP", "STOP");
        JObject reply = ReadObsResponse(CPH.ObsSendRaw("CallVendorRequest",
            "{\"vendorName\":\"aitum-multistream\",\"requestType\":\"stop_output\",\"requestData\":{\"name\":\"YouTube Output\"}}"));
        JObject result = reply["responseData"] as JObject;
        if (result == null || result.Value<bool?>("success") != true)
            throw new InvalidOperationException("Aitum could not stop YouTube Output. Twitch was left running.");

        // Aitum shares Twitch's encoder. Confirm YouTube is stopped before releasing it.
        bool youtubeStopped = false;
        for (int attempt = 0; attempt < 80; attempt++)
        {
            if (!CPH.ObsIsConnected())
                throw new InvalidOperationException("OBS disconnected while stopping YouTube.");
            JObject youtube = FindYouTubeOutput();
            if (youtube == null || youtube.Value<bool?>("outputActive") != true)
            {
                youtubeStopped = true;
                break;
            }
            CPH.Wait(250);
        }
        if (!youtubeStopped)
            throw new InvalidOperationException("YouTube Output did not stop within 20 seconds. Twitch was left running.");

        ShowStreamStatus("STOP", "OFF");
        CPH.ObsStopStreaming();
        for (int attempt = 0; attempt < 80; attempt++)
        {
            if (!CPH.ObsIsConnected())
                throw new InvalidOperationException("OBS disconnected while stopping Twitch.");
            JObject twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
            if (twitch["outputActive"] == null)
                throw new InvalidOperationException("OBS did not return Twitch shutdown status.");
            if (twitch.Value<bool>("outputActive") == false)
                return true;
            CPH.Wait(250);
        }
        throw new InvalidOperationException("Twitch did not stop within 20 seconds.");
    }

    private bool StartBothStreams()
    {
        // Confirm the configured Aitum output before starting either destination.
        JObject configured = ReadObsResponse(CPH.ObsSendRaw("CallVendorRequest",
            "{\"vendorName\":\"aitum-multistream\",\"requestType\":\"get_outputs\",\"requestData\":{}}"));
        JObject vendorData = configured["responseData"] as JObject;
        if (vendorData == null || vendorData.Value<bool?>("success") != true)
            throw new InvalidOperationException("Aitum Multistream is unavailable.");
        JArray configuredOutputs = vendorData["outputs"] as JArray;
        bool youTubeConfigured = false;
        if (configuredOutputs != null)
            foreach (JObject output in configuredOutputs)
                if (output.Value<string>("name") == "YouTube Output")
                    youTubeConfigured = true;
        if (!youTubeConfigured)
            throw new InvalidOperationException("YouTube Output is not configured in the active OBS profile.");

        JObject twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
        JObject existingYouTube = FindYouTubeOutput();
        if (existingYouTube == null || existingYouTube.Value<bool?>("outputActive") != true)
        {
            ShowStreamStatus(twitch.Value<bool?>("outputActive") == true ? GetTwitchViewerStatus(true, false) : "START", "START");
            Process.Start(new ProcessStartInfo(FirefoxPath, "-new-tab \"" + YouTubeStudioUrl + "\"") { UseShellExecute = true });
            // Allow Studio to initialize before starting the encoder. This is a loading grace period.
            CPH.Wait(8000);
            FocusYouTubeStudioFirefox();
            if (!CPH.ObsIsConnected())
                throw new InvalidOperationException("OBS disconnected while opening YouTube Studio.");
            twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
        }
        if (twitch.Value<bool?>("outputActive") != true)
        {
            ShowStreamStatus("START", "START");
            CPH.ObsStartStreaming();
            bool twitchStarted = false;
            for (int attempt = 0; attempt < 80; attempt++)
            {
                CPH.Wait(250);
                if (!CPH.ObsIsConnected())
                    throw new InvalidOperationException("OBS disconnected while starting Twitch.");
                twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
                if (twitch.Value<bool?>("outputActive") == true
                    && twitch.Value<bool?>("outputReconnecting") != true)
                {
                    twitchStarted = true;
                    break;
                }
            }
            if (!twitchStarted)
            {
                ShowStreamStatus("ERROR", "OFF");
                CPH.LogWarn("Twitch YouTube stream control: Twitch did not start within 20 seconds. YouTube was not started.");
                return false;
            }
        }
        if (twitch.Value<bool?>("outputReconnecting") == true)
        {
            ShowStreamStatus("RETRY", "OFF");
            return false;
        }

        JObject youtube = FindYouTubeOutput();
        if (youtube == null || youtube.Value<bool?>("outputActive") != true)
        {
            ShowStreamStatus(GetTwitchViewerStatus(true, false), "START");
            JObject reply = ReadObsResponse(CPH.ObsSendRaw("CallVendorRequest",
                "{\"vendorName\":\"aitum-multistream\",\"requestType\":\"start_output\",\"requestData\":{\"name\":\"YouTube Output\"}}"));
            JObject result = reply["responseData"] as JObject;
            if (result == null || result.Value<bool?>("success") != true)
                throw new InvalidOperationException("Aitum could not start YouTube Output.");
        }
        return true;
    }

    private void FocusYouTubeStudioFirefox()
    {
        // Firefox selects the Studio tab opened by -new-tab. Restore and foreground its window.
        for (int attempt = 0; attempt < 20; attempt++)
        {
            foreach (Process firefox in Process.GetProcessesByName("firefox"))
                using (firefox)
                {
                    IntPtr window = firefox.MainWindowHandle;
                    if (window == IntPtr.Zero || firefox.MainWindowTitle.IndexOf("YouTube Studio", StringComparison.OrdinalIgnoreCase) < 0)
                        continue;
                    if (IsIconic(window))
                        ShowWindowAsync(window, 9);
                    SetForegroundWindow(window);
                    if (GetForegroundWindow() == window)
                        return;
                }
            CPH.Wait(250);
        }
        throw new InvalidOperationException("Could not focus YouTube Studio in Firefox. YouTube startup was cancelled.");
    }

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);

    private void UpdateStreamStatus()
    {
        JObject twitch = ReadObsResponse(CPH.ObsSendRaw("GetStreamStatus", "{}"));
        if (twitch["outputActive"] == null)
            throw new InvalidOperationException("OBS did not return Twitch output status.");
        bool twitchOn = twitch.Value<bool>("outputActive");
        bool twitchReconnecting = twitch.Value<bool?>("outputReconnecting") == true;
        JObject youtube = FindYouTubeOutput();
        bool youTubeOn = youtube != null && youtube.Value<bool?>("outputActive") == true;
        bool youTubeReconnecting = false;
        if (youTubeOn)
        {
            JObject status = ReadObsResponse(CPH.ObsSendRaw("GetOutputStatus",
                new JObject { ["outputName"] = YouTubeOutputName }.ToString()));
            youTubeOn = status.Value<bool?>("outputActive") == true;
            youTubeReconnecting = status.Value<bool?>("outputReconnecting") == true;
        }
        ShowStreamStatus(GetTwitchViewerStatus(twitchOn, twitchReconnecting),
            youTubeReconnecting ? "RETRY" : youTubeOn ? GetYouTubeViewerStatus() : "OFF");
    }

    private void UpdateTwitchBroadcastEvent()
    {
        bool isTest;
        if (CPH.TryGetArg("isTest", out isTest) && isTest)
            return;
        string eventType = CPH.GetEventType().ToString();
        bool live;
        if (eventType == "TwitchStreamOnline")
            live = true;
        else if (eventType == "TwitchStreamOffline")
            live = false;
        else if (eventType == "TwitchPresentViewers" && !twitchEventsDisconnected
            && CPH.TryGetArg("isLive", out live))
        {
            // Periodic Twitch state also recovers after joining an already-running broadcast.
        }
        else if (eventType == "TwitchBroadcasterEventSubDisconnected"
            || eventType == "TwitchBroadcasterEventSubConnected")
        {
            twitchBroadcastLive = null;
            twitchEventsDisconnected = eventType == "TwitchBroadcasterEventSubDisconnected";
            return;
        }
        else
            return;
        twitchBroadcastLive = live;
        twitchBroadcastChecked = DateTime.UtcNow;
    }

    private string GetTwitchViewerStatus(bool outputActive, bool reconnecting)
    {
        if (reconnecting)
            return "RETRY";
        if (!outputActive)
        {
            // A subsequent encoder session must earn a fresh live confirmation.
            twitchBroadcastLive = null;
            return "OFF";
        }
        if (DateTime.UtcNow - twitchBroadcastChecked > TimeSpan.FromMinutes(12))
            twitchBroadcastLive = null;
        return twitchBroadcastLive == true ? "ON" : twitchBroadcastLive == false ? "OFF" : "START";
    }

    private string GetYouTubeViewerStatus()
    {
        // An active RTMP output can still be a Studio preview. Require a live, viewable broadcast.
        try
        {
            var broadcasts = CPH.YouTubeGetMonitoredBroadcasts();
            int liveBroadcasts = 0;
            if (broadcasts != null)
                foreach (var broadcast in broadcasts)
                    if (broadcast.ChannelId == YouTubeChannelId
                        && String.Equals(broadcast.Status, "live", StringComparison.OrdinalIgnoreCase)
                        && (String.Equals(broadcast.Privacy, "public", StringComparison.OrdinalIgnoreCase)
                            || String.Equals(broadcast.Privacy, "unlisted", StringComparison.OrdinalIgnoreCase)))
                        liveBroadcasts++;
            // Do not claim a specific output is live when multiple broadcasts make it ambiguous.
            return liveBroadcasts == 1 ? "ON" : "START";
        }
        catch (Exception error)
        {
            if (previousError != error.Message)
                CPH.LogWarn("Twitch YouTube stream control: YouTube live status is unavailable: " + error.Message);
            previousError = error.Message;
            return "START";
        }
    }

    private JObject FindYouTubeOutput()
    {
        JObject reply = ReadObsResponse(CPH.ObsSendRaw("GetOutputList", "{}"));
        JArray outputs = reply["outputs"] as JArray;
        if (outputs == null)
            throw new InvalidOperationException("OBS did not return its output list.");
        foreach (JObject output in outputs)
            if (output.Value<string>("outputName") == YouTubeOutputName)
                return output;
        return null;
    }

    private JObject ReadObsResponse(string json)
    {
        if (String.IsNullOrWhiteSpace(json))
            throw new InvalidOperationException("OBS returned an empty response.");
        JObject response = JObject.Parse(json);
        // Streamer.bot returns response data; accept a full OBS response as well.
        if (response["requestStatus"] != null)
        {
            if (response["requestStatus"].Value<bool?>("result") != true)
                throw new InvalidOperationException("OBS request failed: " + response["requestStatus"]["comment"]);
            return (JObject)response["responseData"];
        }
        return response;
    }

    private void ShowStreamStatus(string twitch, string youtube)
    {
        string artwork = Path.Combine(Environment.GetEnvironmentVariable("KPM_STREAM_STATUS_ART_DIR") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Streamer Bot", "data", "stream-deck-artwork", "twitch-youtube"), "tw-" + twitch.ToLowerInvariant() + "-yt-" + youtube.ToLowerInvariant() + ".png");
        if (artwork == previousArtwork && DateTime.UtcNow - previousArtworkSent < TimeSpan.FromSeconds(10))
            return;
        foreach (string button in CompatibleButtonIds) {
            CPH.StreamDeckSetTitle(button, File.Exists(artwork) ? "" : "TW " + twitch + "\nYT " + youtube);
            if (File.Exists(artwork)) CPH.StreamDeckSetBackgroundLocal(button, artwork);
        }
        previousArtwork = artwork;
        previousArtworkSent = DateTime.UtcNow;
    }
}
