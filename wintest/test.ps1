Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class U {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint c, uint t);
  public struct R { public int L, T, Rt, B; }
}
"@
[U]::SetProcessDPIAware() | Out-Null
$dir = $PSScriptRoot; $out = "$dir/out"; New-Item -ItemType Directory -Force $out | Out-Null; $exe = "$dir/CubeSerpent.exe"
function Say($k, $v) { $s = "$k : $v"; Write-Host $s; Add-Content "$out/log.txt" $s -Encoding utf8 }
function Shot($n) { $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$out/$n.png"); $i.Dispose() }
function Key([byte]$k, $alt = $false, $noscan = $false) { $sc = if ($noscan) { 0 } else { [byte][U]::MapVirtualKey($k, 0) }; $x = if ($k -ge 0x25 -and $k -le 0x28) { 1 } else { 0 }; if ($alt) { [U]::keybd_event(18, 56, 0, 0) }; [U]::keybd_event($k, $sc, $x, 0); Start-Sleep -m 60; [U]::keybd_event($k, $sc, 2 + $x, 0); if ($alt) { [U]::keybd_event(18, 56, 2, 0) } }
function Gone { $t = Get-Date; while ((P).Count -and ((Get-Date) - $t).TotalSeconds -lt 15) { Start-Sleep -m 100 }; "剩 $((P).Count) 个，用时 $([int]((Get-Date) - $t).TotalMilliseconds) ms" }
function Click($x, $y, $right = $false) { [U]::SetCursorPos($x, $y) | Out-Null; Start-Sleep -m 150; if ($right) { [U]::mouse_event(8, 0, 0, 0, 0); [U]::mouse_event(16, 0, 0, 0, 0) } else { [U]::mouse_event(2, 0, 0, 0, 0); Start-Sleep -m 60; [U]::mouse_event(4, 0, 0, 0, 0) } }
function P { @(Get-Process CubeSerpent -ErrorAction SilentlyContinue) }
function Launch { $t = Get-Date; Start-Process $exe; while (((Get-Date) - $t).TotalSeconds -lt 40) { $p = P | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1; if ($p -and $p.MainWindowTitle) { return [int]((Get-Date) - $t).TotalMilliseconds }; Start-Sleep -m 60 }; '没出现' }
function Rect { $p = P | Select-Object -First 1; $r = New-Object U+R; [U]::GetWindowRect($p.MainWindowHandle, [ref]$r) | Out-Null; "$($r.L),$($r.T) - $($r.Rt),$($r.B) 最大化=$([U]::IsZoomed($p.MainWindowHandle)) 在最前=$([U]::GetForegroundWindow() -eq $p.MainWindowHandle)" }
Say '屏幕' ([System.Windows.Forms.Screen]::PrimaryScreen.Bounds)
Say '首次启动出窗口 ms' (Launch); Start-Sleep 9; Say '窗口' (Rect); Shot '01-home'
$W = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
Key 13; Start-Sleep 5; Shot '02-play-noclick'
Key 0x26; Start-Sleep -m 900; Key 0x25; Start-Sleep -m 700; Shot '03-turned'
Key 0x20; Start-Sleep -m 700; Shot '04-space'
Key 0x1B; Start-Sleep 2; Shot '05-pause'
Click ([int]($W.Width / 2)) 200 $true; Start-Sleep 1; Shot '06-rightclick'; Key 0x1B; Start-Sleep 1
Key 0x7A; Start-Sleep 3; Say 'F11 后' (Rect); Shot '07-full'
Key 0x7A; Start-Sleep 3; Say '再按 F11' (Rect)
Key 0x7A $false $true; Start-Sleep 3; Say '不带扫描码的 F11' (Rect)
Start-Process $exe; Start-Sleep 5; Say '重复双击后进程数' (P).Count
Key 0x73 $true; Say 'Alt+F4' (Gone)
Say '再次启动出窗口 ms' (Launch); Start-Sleep 7; Say '记住全屏' (Rect); Shot '08-again'
Key 0x73 $true; Say 'Alt+F4' (Gone); Shot '09-end'
Say '存档目录 MB' ([math]::Round((Get-ChildItem "$env:LOCALAPPDATA/CubeSerpent3" -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1))
