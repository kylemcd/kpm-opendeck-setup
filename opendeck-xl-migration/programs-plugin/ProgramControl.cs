using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;

public class ProgramSettings {
    public string name { get; set; }
    public string executable { get; set; }
    public string source { get; set; }
    public string arguments { get; set; }
    public string appId { get; set; }
    public string[] processPaths { get; set; }
    public string[] inaccessibleProcessNames { get; set; }
    public ProcessPrefix[] processPrefixes { get; set; }
}
public class ProcessPrefix {
    public string directory { get; set; }
    public string filePrefix { get; set; }
}

public static class ProgramControl {
    private delegate bool EnumWindowProc(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowProc callback, IntPtr extra);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("user32.dll")] private static extern IntPtr GetLastActivePopup(IntPtr window);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr window);
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint source, uint target, bool attach);
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();

    private static string FullPath(string value) { return Path.GetFullPath(value).TrimEnd('\\'); }
    private static bool SamePath(string left, string right) { return String.Equals(FullPath(left), FullPath(right), StringComparison.OrdinalIgnoreCase); }

    // Match executable paths, including bounded versioned app directories, not generic process names.
    private static List<Process> FindProcesses(ProgramSettings settings) {
        var found = new List<Process>();
        foreach (Process process in Process.GetProcesses()) {
            try {
                string name = process.ProcessName;
                bool candidate = (settings.processPaths ?? new string[0]).Any(p => String.Equals(Path.GetFileNameWithoutExtension(p), name, StringComparison.OrdinalIgnoreCase))
                    || (settings.inaccessibleProcessNames ?? new string[0]).Contains(name, StringComparer.OrdinalIgnoreCase)
                    || (settings.processPrefixes ?? new ProcessPrefix[0]).Any(p => name.StartsWith(Path.GetFileNameWithoutExtension(p.filePrefix), StringComparison.OrdinalIgnoreCase));
                if (!candidate) { process.Dispose(); continue; }
                string executable = process.MainModule.FileName;
                bool exact = (settings.processPaths ?? new string[0]).Any(p => SamePath(p, executable));
                bool prefixed = (settings.processPrefixes ?? new ProcessPrefix[0]).Any(p =>
                    FullPath(executable).StartsWith(FullPath(p.directory) + "\\", StringComparison.OrdinalIgnoreCase)
                    && Path.GetFileName(executable).StartsWith(p.filePrefix, StringComparison.OrdinalIgnoreCase));
                if (exact || prefixed) { found.Add(process); continue; }
            } catch (System.ComponentModel.Win32Exception) {
                // Elevated UI processes can deny path queries. Only explicit UI aliases may fall back to name matching.
                try {
                    if ((settings.inaccessibleProcessNames ?? new string[0]).Contains(process.ProcessName, StringComparer.OrdinalIgnoreCase)) {
                        found.Add(process); continue;
                    }
                } catch { }
            } catch { }
            process.Dispose();
        }
        return found;
    }
    private static List<IntPtr> WindowsFor(List<Process> processes, bool rootsOnly) {
        var ids = new HashSet<int>(processes.Select(p => p.Id));
        var result = new List<IntPtr>();
        EnumWindows(delegate(IntPtr window, IntPtr unused) {
            uint pid; GetWindowThreadProcessId(window, out pid);
            if (ids.Contains((int)pid) && IsWindowVisible(window) && (!rootsOnly || GetWindow(window, 4) == IntPtr.Zero)) result.Add(window);
            return true;
        }, IntPtr.Zero);
        return result;
    }
    private static void ReleaseProcesses(List<Process> processes) { foreach (var process in processes) process.Dispose(); }

    private static bool FocusWindow(IntPtr window) {
        uint unused;
        uint current = GetCurrentThreadId();
        uint foreground = GetWindowThreadProcessId(GetForegroundWindow(), out unused);
        uint target = GetWindowThreadProcessId(window, out unused);
        bool attachForeground = foreground != 0 && foreground != current && AttachThreadInput(current, foreground, true);
        bool attachTarget = target != 0 && target != current && target != foreground && AttachThreadInput(current, target, true);
        try {
            ShowWindowAsync(window, IsIconic(window) ? 9 : 5);
            Thread.Sleep(80);
            BringWindowToTop(window);
            SetForegroundWindow(window);
            Thread.Sleep(80);
            return GetForegroundWindow() == window;
        } finally {
            if (attachTarget) AttachThreadInput(current, target, false);
            if (attachForeground) AttachThreadInput(current, foreground, false);
        }
    }
    private static bool FocusExisting(ProgramSettings settings) {
        var processes = FindProcesses(settings);
        try {
            var windows = WindowsFor(processes, true);
            if (windows.Count == 0) return false;
            IntPtr popup = GetLastActivePopup(windows[0]);
            return FocusWindow(IsWindowVisible(popup) && IsWindowEnabled(popup) ? popup : windows[0]);
        } finally { ReleaseProcesses(processes); }
    }
    private static object Launch(ProgramSettings settings) {
        if (FocusExisting(settings)) return new { ok = true, operation = "focused" };
        // A visible app whose focus was denied must not be launched a second time.
        var processes = FindProcesses(settings);
        bool visible = WindowsFor(processes, true).Count > 0;
        ReleaseProcesses(processes);
        if (visible) return new { ok = false, reason = "Windows denied foreground activation" };
        ProcessStartInfo start;
        if (!String.IsNullOrWhiteSpace(settings.appId)) {
            start = new ProcessStartInfo("explorer.exe", "shell:AppsFolder\\" + settings.appId);
        } else {
            string target = !String.IsNullOrWhiteSpace(settings.source) && File.Exists(settings.source) ? settings.source : settings.executable;
            if (String.IsNullOrWhiteSpace(target) || !File.Exists(target)) return new { ok = false, reason = "Application target is missing" };
            start = new ProcessStartInfo(target, settings.arguments ?? "");
            start.WorkingDirectory = Path.GetDirectoryName(target);
        }
        start.UseShellExecute = true;
        using (var launched = Process.Start(start)) { }
        for (int retry = 0; retry < 24; retry++) {
            Thread.Sleep(200);
            if (FocusExisting(settings)) return new { ok = true, operation = "launched-and-focused" };
        }
        // Some utilities deliberately have only a tray icon.
        processes = FindProcesses(settings);
        bool running = processes.Count > 0;
        ReleaseProcesses(processes);
        return new { ok = running, operation = "launched", reason = running ? "Tray application is running" : "Application did not start" };
    }
    private static object Quit(ProgramSettings settings) {
        var processes = FindProcesses(settings);
        try {
            foreach (IntPtr window in WindowsFor(processes, true))
                if (IsWindowEnabled(window)) PostMessage(window, 0x0010, IntPtr.Zero, IntPtr.Zero);
        } finally { ReleaseProcesses(processes); }
        Thread.Sleep(1200);
        processes = FindProcesses(settings);
        try {
            // Keep confirmation dialogs open. Do not force a visible application to exit.
            if (WindowsFor(processes, false).Count > 0) return new { ok = false, reason = "Application is waiting to close; check its window" };
            // Quit residual tray processes after their windows close. Hardware services are excluded by settings.
            foreach (var process in processes) { try { process.Kill(); process.WaitForExit(1000); } catch (InvalidOperationException) { } }
            return new { ok = true, operation = "quit" };
        } finally { ReleaseProcesses(processes); }
    }
    private static object Status(ProgramSettings settings) {
        var processes = FindProcesses(settings);
        try {
            var windows = WindowsFor(processes, true);
            return new { ok = true, processes = processes.Count, windows = windows.Count, minimized = windows.Any(IsIconic), foreground = windows.Contains(GetForegroundWindow()), processIds = processes.Select(p => p.Id).ToArray() };
        } finally { ReleaseProcesses(processes); }
    }
    public static int Main(string[] args) {
        try {
            var json = new JavaScriptSerializer();
            var settings = json.Deserialize<ProgramSettings>(Console.In.ReadToEnd());
            object result;
            switch (args.Length > 0 ? args[0] : "") {
                case "launch": result = Launch(settings); break;
                case "quit": result = Quit(settings); break;
                case "status": result = Status(settings); break;
                default: throw new ArgumentException("Unknown Programs operation");
            }
            Console.WriteLine(json.Serialize(result));
            return 0;
        } catch (Exception error) { Console.Error.WriteLine("Programs helper: " + error.Message); return 1; }
    }
}
