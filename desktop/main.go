//go:build windows

// 立方之蛇的 Windows 外壳：把打包好的网页游戏嵌进 exe，用系统自带的 WebView2 内核开一个原生窗口。
// 电脑上没有 WebView2 时，改用默认浏览器打开，保证双击一定能玩到。
package main

import (
	"context"
	"embed"
	"io/fs"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	"github.com/wailsapp/go-webview2/webviewloader"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed game/index.html
var game embed.FS

const windowClass = "CubeSerpentWindow"

func main() {
	data := dataDir()
	// CubeSerpent.exe --browser：窗口打不开或黑屏时，强制用浏览器玩
	if len(os.Args) > 1 && os.Args[1] == "--browser" {
		openInBrowser(data)
		return
	}
	if v, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || v == "" {
		openInBrowser(data)
		return
	}
	if err := run(data); err != nil {
		openInBrowser(data)
	}
}

func run(data string) error {
	assets, err := fs.Sub(game, "game")
	if err != nil {
		return err
	}
	var app context.Context
	teal := windows.RGB(0x2f, 0xae, 0x9f)
	ink := windows.RGB(0x0d, 0x33, 0x38)
	return wails.Run(&options.App{
		Title:                    "立方之蛇",
		Width:                    1280,
		Height:                   780,
		WindowStartState:         startState(),
		MinWidth:                 480,
		MinHeight:                360,
		BackgroundColour:         options.NewRGB(0x2f, 0xae, 0x9f),
		AssetServer:              &assetserver.Options{Assets: assets},
		EnableDefaultContextMenu: true, // 分享海报要靠右键保存；其余地方游戏自己屏蔽了右键
		OnStartup: func(ctx context.Context) {
			app = ctx
			runtime.WindowShow(ctx) // 默认要等网页加载完才出窗口，慢电脑上像没反应；先把窗口亮出来
		},
		OnDomReady: func(context.Context) { focusGame() },
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: "cube-serpent-3-6f0c1f1e",
			OnSecondInstanceLaunch: func(options.SecondInstanceData) {
				if app != nil {
					runtime.WindowUnminimise(app)
					runtime.Show(app)
				}
			},
		},
		Windows: &windows.Options{
			WindowClassName:     windowClass,
			WebviewUserDataPath: filepath.Join(data, "webview"),
			DisablePinchZoom:    true,
			CustomTheme: &windows.ThemeSettings{
				LightModeTitleBar: teal, LightModeTitleBarInactive: teal, LightModeTitleText: ink, LightModeTitleTextInactive: ink, LightModeBorder: teal, LightModeBorderInactive: teal,
				DarkModeTitleBar: teal, DarkModeTitleBarInactive: teal, DarkModeTitleText: ink, DarkModeTitleTextInactive: ink, DarkModeBorder: teal, DarkModeBorderInactive: teal,
			},
		},
	})
}

// 网页加载完后把键盘焦点交给它，不然要先点一下鼠标，按键才有反应
func focusGame() {
	user32 := syscall.NewLazyDLL("user32.dll")
	class, _ := syscall.UTF16PtrFromString(windowClass)
	hwnd, _, _ := user32.NewProc("FindWindowW").Call(uintptr(unsafe.Pointer(class)), 0)
	front, _, _ := user32.NewProc("GetForegroundWindow").Call()
	if hwnd != 0 && hwnd == front {
		const wmSetFocus = 0x0007
		user32.NewProc("PostMessageW").Call(hwnd, wmSetFocus, 0, 0)
	}
}

// 屏幕放不下默认窗口时直接最大化，不然标题栏会跑到屏幕外面（1366×768 的笔记本就会）
func startState() options.WindowStartState {
	user32 := syscall.NewLazyDLL("user32.dll")
	const smCxScreen, smCyScreen = 0, 1
	w, _, _ := user32.NewProc("GetSystemMetrics").Call(smCxScreen)
	h, _, _ := user32.NewProc("GetSystemMetrics").Call(smCyScreen)
	dpi, _, _ := user32.NewProc("GetDpiForSystem").Call()
	if dpi == 0 {
		dpi = 96
	}
	if w*96/dpi < 1340 || h*96/dpi < 860 {
		return options.Maximised
	}
	return options.Normal
}

// 存档目录：%LOCALAPPDATA%\CubeSerpent3
func dataDir() string {
	base, err := os.UserCacheDir()
	if err != nil {
		base = os.TempDir()
	}
	dir := filepath.Join(base, "CubeSerpent3")
	if os.MkdirAll(dir, 0o755) != nil {
		return os.TempDir()
	}
	return dir
}

func openInBrowser(data string) {
	html, err := game.ReadFile("game/index.html")
	page := filepath.Join(data, "立方之蛇.html")
	if err == nil {
		err = os.WriteFile(page, html, 0o644)
	}
	if err == nil && shellOpen(page) {
		return
	}
	message("游戏没能打开。请换用网页版，或联系作者。\nCould not start the game. Please use the web version instead.")
}

func shellOpen(path string) bool {
	p, _ := syscall.UTF16PtrFromString(path)
	verb, _ := syscall.UTF16PtrFromString("open")
	const swShowNormal = 1
	r, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(p)), 0, 0, swShowNormal)
	return r > 32
}

func message(text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString("立方之蛇")
	const mbIconError = 0x10
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), mbIconError)
}
