# -*- coding: utf-8 -*-
"""字体。pygame 自带字体不含中文，必须自己找一个能画汉字的。"""
import os
import sys

import pygame

_CANDIDATES = [
    "microsoftyaheiui", "microsoftyahei", "msyh", "simhei", "simsun",
    "dengxian", "notosanscjksc", "notosanssc", "sourcehansanssc",
    "wenquanyimicrohei", "wqy-microhei", "pingfangsc", "stheiti",
    "heitisc", "hiraginosansgb", "arialunicodems", "dejavusans",
]
_FILES = [
    r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\msyhl.ttc",
    r"C:\Windows\Fonts\simhei.ttf", r"C:\Windows\Fonts\simsun.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]

_path = None
_cache = {}
_resolved = False


def _resolve():
    global _path, _resolved
    if _resolved:
        return
    _resolved = True
    probe = "立方之蛇"
    for name in _CANDIDATES:
        try:
            p = pygame.font.match_font(name)
        except Exception:
            p = None
        if p and _can_render(p, probe):
            _path = p
            return
    for p in _FILES:
        if os.path.exists(p) and _can_render(p, probe):
            _path = p
            return
    _path = None


def _can_render(path, text):
    try:
        f = pygame.font.Font(path, 22)
        s = f.render(text, True, (255, 255, 255))
        return s.get_width() > len(text) * 6
    except Exception:
        return False


def get(size, bold=False):
    _resolve()
    key = (int(size), bool(bold))
    f = _cache.get(key)
    if f is not None:
        return f
    try:
        if _path:
            f = pygame.font.Font(_path, int(size))
        else:
            f = pygame.font.Font(None, int(size * 1.15))
        f.set_bold(bold)
    except Exception:
        f = pygame.font.Font(None, int(size * 1.15))
    _cache[key] = f
    return f


def has_cjk():
    _resolve()
    return _path is not None
