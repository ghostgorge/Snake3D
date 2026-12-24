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
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
function Find($re) { $r = [System.Windows.Automation.AutomationElement]::FromHandle((P | Select-Object -First 1).MainWindowHandle); $c = New-Object System.Windows.Automation.OrCondition((New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)), (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Image))); foreach ($e in $r.FindAll('Descendants', $c)) { if ($e.Current.Name -match $re) { return $e.Current.BoundingRectangle } } }
function ClickOn($re, $right = $false) { $b = Find $re; if ($b) { Click ([int]($b.X + $b.Width / 2)) ([int]($b.Y + $b.Height / 2)) $right; return "$b" }; '没找到' }
Say '首次启动出窗口 ms' (Launch); Start-Sleep 8; Key 13; Start-Sleep 2; Shot 's1'; Start-Sleep 2; Shot 's2'
$t = Get-Date; $dead = $false
while (-not $dead -and ((Get-Date) - $t).TotalSeconds -lt 120) { foreach ($k in 0x26, 0x25, 0x28, 0x27, 0x26, 0x25, 0x28, 0x27) { Key $k; Start-Sleep -m 130 }; if (Find '^(Share|分享)$') { $dead = $true; break }; foreach ($k in (0x26, 0x25, 0x28, 0x27 | Get-Random)) { Key $k }; Start-Sleep -m (Get-Random -Min 600 -Max 1800) }
Say '死亡并出现结算' "$dead $([int]((Get-Date) - $t).TotalSeconds)s"; Start-Sleep 1; Shot 's3'
Say '点分享' (ClickOn '^(Share|分享)$'); Start-Sleep 2; Shot 's4'
Say '点复制' (ClickOn '(Copy result|复制战绩)'); Start-Sleep 1; Say '剪贴板' ((Get-Clipboard -Raw) -replace "`r?`n", ' / ')
Say '右键海报' (ClickOn '(Score poster|战绩海报)' $true); Start-Sleep 2; Shot 's5'
Key 0x28; Start-Sleep -m 300; Key 0x28; Start-Sleep -m 300; Shot 's6'; Key 13; Start-Sleep 4; Shot 's7'
