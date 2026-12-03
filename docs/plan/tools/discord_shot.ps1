param([string]$Channel = '', [string]$Out = "$env:TEMP\dc.png", [int]$Scroll = 0, [switch]$NoFocus)
# Read-only helper (owner rule: Discord is read from the DESKTOP app with screenshots, never a browser, never post).
#   powershell -File docs\plan\tools\discord_shot.ps1 -Channel swarmhive -Out C:\...\r0.png     (jump to a channel)
#   powershell -File docs\plan\tools\discord_shot.ps1 -NoFocus -Scroll -8 -Out C:\...\u1.png      (scroll up 8 wheel ticks)
# Brings the Discord window forward, optionally jumps to a channel (Ctrl+K), optionally scrolls (negative = up), saves a
# screenshot of the Discord window. Never types into a message box.
# If the Windows photo screensaver holds the screen (CopyFromScreen "invalid handle", SendKeys "access denied"), it is
# closed first (PhotoScreensaver.scr; the input desktop is then "Default" again).
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(int f, int dx, int dy, int d, int e);
  public struct RECT { public int L, T, R, B; }
}
"@
Get-Process | Where-Object { $_.ProcessName -like '*Screensaver*' -or ($_.Path -and $_.Path -like '*.scr') } | ForEach-Object { Stop-Process -Id $_.Id -Force; Start-Sleep -Seconds 3 }
$p = Get-Process Discord -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Output 'no Discord window'; exit 1 }
$h = $p.MainWindowHandle
if (-not $NoFocus) { [W]::ShowWindow($h, 9) | Out-Null; [W]::SetForegroundWindow($h) | Out-Null; Start-Sleep -Milliseconds 600 }
if ($Channel) {
  [System.Windows.Forms.SendKeys]::SendWait('^k'); Start-Sleep -Milliseconds 700
  [System.Windows.Forms.SendKeys]::SendWait($Channel); Start-Sleep -Milliseconds 1200
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 2000
}
$r = New-Object W+RECT; [W]::GetWindowRect($h, [ref]$r) | Out-Null
if ($Scroll -ne 0) {
  $cx = [int]($r.L + ($r.R - $r.L) * 0.6); $cy = [int]($r.T + ($r.B - $r.T) * 0.5)
  [W]::SetCursorPos($cx, $cy); Start-Sleep -Milliseconds 200
  $n = [Math]::Abs($Scroll); $d = if ($Scroll -lt 0) { 120 } else { -120 }
  for ($i = 0; $i -lt $n; $i++) { [W]::mouse_event(0x0800, 0, 0, $d, 0); Start-Sleep -Milliseconds 60 }
  Start-Sleep -Milliseconds 1200
}
$w = $r.R - $r.L; $hh = $r.B - $r.T
$bmp = New-Object System.Drawing.Bitmap $w, $hh
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
Write-Output "saved $Out ($w x $hh)"
