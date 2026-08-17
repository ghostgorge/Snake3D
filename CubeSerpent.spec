# -*- mode: python ; coding: utf-8 -*-
#
# 立方之蛇 CUBE SERPENT — PyInstaller 打包脚本
#
# 几条踩过坑的规矩，改的时候别顺手删了：
#   1. hookspath 指向 pyi_hooks/，里面是空 hook，用来盖掉 PyInstaller 官方
#      的 pywin32 hook。这台机器上 pywin32 的元数据是坏的，官方 hook 一跑
#      就崩在收集阶段。
#   2. excludes 里只能放「确定用不到的第三方大包」，绝不能塞标准库或
#      setuptools —— 那会让 exe 在启动时找不到 encodings 直接闪退。
#   3. console=False。窗口模式下 sys.stdout 是 None，main.py 已经做了兜底。

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=[],
    hiddenimports=['numpy'],
    hookspath=['pyi_hooks'],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # 用不到的第三方重包（标准库一个都不能进这个列表）
        'tkinter', 'matplotlib', 'scipy', 'pandas', 'PIL', 'cv2',
        'IPython', 'jupyter', 'notebook', 'sphinx', 'pytest',
        'PyQt5', 'PyQt6', 'PySide2', 'PySide6', 'wx',
        'pythoncom', 'pywintypes', 'win32com', 'win32api', 'win32con',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='CubeSerpent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
