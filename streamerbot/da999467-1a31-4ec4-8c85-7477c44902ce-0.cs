using System;
public class CPHInline {
  public bool Execute() {
    string button; CPH.TryGetArg("sdButtonId", out button);
    try {
      var clip = CPH.CreateClip(null, 30);
      if (clip == null || String.IsNullOrEmpty(clip.Url)) throw new InvalidOperationException("No Twitch clip was created. Check that the channel is live and clips are enabled.");
      CPH.SetGlobalVar("OpenDeck.LastTwitchClipUrl", clip.Url, true);
      if (!String.IsNullOrEmpty(button)) CPH.StreamDeckShowOk(button);
      return true;
    } catch (Exception error) {
      CPH.LogError("OpenDeck Twitch clip: " + error.Message);
      if (!String.IsNullOrEmpty(button)) CPH.StreamDeckShowAlert(button);
      return false;
    }
  }
}