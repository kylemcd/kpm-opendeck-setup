using System;
using System.IO;
using System.Windows.Forms;
public static class ProgramFixture {
    [STAThread] public static void Main(string[] args) {
        var form = new Form { Text = "OpenDeck Programs verification", Width = 380, Height = 150 };
        if (Array.IndexOf(args, "--minimized") >= 0) form.WindowState = FormWindowState.Minimized;
        form.Controls.Add(new Label { Text = "Temporary launcher test. Closes automatically.", Dock = DockStyle.Fill });
        if (Array.IndexOf(args, "--cancel-close") >= 0) form.FormClosing += (sender, e) => e.Cancel = true;
        var timeout = new Timer { Interval = 60000 };
        timeout.Tick += (sender, e) => Environment.Exit(0);
        timeout.Start();
        Application.Run(form);
    }
}
