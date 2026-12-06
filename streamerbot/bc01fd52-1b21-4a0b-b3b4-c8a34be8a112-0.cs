using System;
using System.Diagnostics;
public class CPHInline {
  public bool Execute() {
    string url = CPH.GetGlobalVar<string>("OpenDeck.LastTwitchClipUrl", true);
    if (String.IsNullOrEmpty(url)) {
      string button; CPH.TryGetArg("sdButtonId", out button);
      if (!String.IsNullOrEmpty(button)) CPH.StreamDeckShowAlert(button);
      CPH.LogWarn("OpenDeck Twitch clip: create a clip with the OpenDeck clip button first.");
      return false;
    }
    if (String.IsNullOrEmpty(url)) return false;
    Uri uri;
    if (!Uri.TryCreate(url, UriKind.Absolute, out uri) || uri.Scheme != "https" || !(uri.Host == "clips.twitch.tv" || uri.Host.EndsWith(".twitch.tv"))) return false;
    Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    return true;
  }
}