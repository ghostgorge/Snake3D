# -*- coding: utf-8 -*-
"""菜单控件。全键盘驱动。"""
import math

import pygame

from core.config import (C_ACC, C_ACC2, C_BAD, C_DIM, C_OK, C_PANEL,
                         C_PANEL_HI, C_TEXT)
from . import fonts


def text(surf, s, pos, size=22, color=C_TEXT, anchor="topleft", bold=False,
         alpha=255):
    f = fonts.get(size, bold)
    img = f.render(str(s), True, color)
    if alpha < 255:
        img.set_alpha(alpha)
    r = img.get_rect()
    setattr(r, anchor, pos)
    surf.blit(img, r)
    return r


def wrap_text(surf, s, pos, width, size=20, color=C_TEXT, line_gap=6):
    f = fonts.get(size)
    x, y = pos
    for para in str(s).split("\n"):
        line = ""
        for ch in para:
            t = line + ch
            if f.size(t)[0] > width and line:
                surf.blit(f.render(line, True, color), (x, y))
                y += f.get_height() + line_gap
                line = ch
            else:
                line = t
        surf.blit(f.render(line, True, color), (x, y))
        y += f.get_height() + line_gap
    return y


def panel(surf, rect, alpha=210, border=C_PANEL_HI, radius=10):
    r = pygame.Rect(rect)
    s = pygame.Surface(r.size, pygame.SRCALPHA)
    pygame.draw.rect(s, (C_PANEL[0], C_PANEL[1], C_PANEL[2], alpha),
                     s.get_rect(), border_radius=radius)
    surf.blit(s, r.topleft)
    pygame.draw.rect(surf, border, r, 1, border_radius=radius)


def bar(surf, rect, frac, color, back=(40, 48, 74), radius=4):
    r = pygame.Rect(rect)
    pygame.draw.rect(surf, back, r, border_radius=radius)
    w = int(r.w * max(0.0, min(1.0, frac)))
    if w > 0:
        pygame.draw.rect(surf, color, (r.x, r.y, w, r.h), border_radius=radius)


def stars(surf, pos, got, total=3, size=13, gap=5):
    x, y = pos
    for i in range(total):
        col = C_ACC2 if i < got else (58, 66, 92)
        pts = []
        for k in range(10):
            a = -math.pi / 2 + k * math.pi / 5
            rr = size if k % 2 == 0 else size * 0.45
            pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
        pygame.draw.polygon(surf, col, pts)
        x += size * 2 + gap
    return x


class Menu:
    """竖排菜单。每项是 dict(label, value, kind, opts, on, enabled)。"""

    def __init__(self, items, x, y, gap=44, size=26, width=420, center=False):
        self.items = items
        self.x = x
        self.y = y
        self.gap = gap
        self.size = size
        self.width = width
        self.center = center
        self.sel = 0
        self.t = 0.0
        self._first_enabled()

    def _first_enabled(self):
        for i, it in enumerate(self.items):
            if it.get("enabled", True):
                self.sel = i
                return

    def move(self, d):
        n = len(self.items)
        for _ in range(n):
            self.sel = (self.sel + d) % n
            if self.items[self.sel].get("enabled", True):
                return True
        return False

    def current(self):
        return self.items[self.sel] if self.items else None

    def cycle(self, d):
        it = self.current()
        if not it or it.get("kind") != "opt":
            return False
        opts = it["opts"]
        i = (opts.index(it["value"]) + d) % len(opts) if it["value"] in opts else 0
        it["value"] = opts[i]
        if it.get("on_change"):
            it["on_change"](it["value"])
        return True

    def update(self, dt):
        self.t += dt

    def draw(self, surf):
        y = self.y
        for i, it in enumerate(self.items):
            on = (i == self.sel)
            en = it.get("enabled", True)
            col = C_TEXT if en else (78, 86, 110)
            if on and en:
                col = C_ACC
            label = it["label"]
            if self.center:
                if on and en:
                    glow = 0.5 + 0.5 * math.sin(self.t * 5)
                    text(surf, "> " + label + " <", (self.x, y), self.size,
                         (int(C_ACC[0] * (0.75 + 0.25 * glow)),
                          int(C_ACC[1] * (0.75 + 0.25 * glow)),
                          int(C_ACC[2] * (0.75 + 0.25 * glow))), "midtop", True)
                else:
                    text(surf, label, (self.x, y), self.size, col, "midtop")
            else:
                if on and en:
                    pygame.draw.rect(surf, (34, 44, 74),
                                     (self.x - 12, y - 6, self.width + 24,
                                      self.size + 14), border_radius=8)
                    pygame.draw.rect(surf, C_ACC,
                                     (self.x - 12, y - 6, 3, self.size + 14))
                text(surf, label, (self.x, y), self.size, col)
                if it.get("kind") == "opt":
                    v = it.get("display", lambda x: x)(it["value"])
                    vc = C_ACC2 if on else C_DIM
                    text(surf, "< %s >" % v, (self.x + self.width, y), self.size,
                         vc, "topright")
                elif it.get("kind") == "info":
                    text(surf, it.get("value", ""), (self.x + self.width, y),
                         self.size, C_DIM, "topright")
            if it.get("desc") and on:
                text(surf, it["desc"], (self.x, y + self.size + 8), 17, C_DIM)
                y += 22
            y += self.gap


def key_hint(surf, items, pos, size=16, gap=18, color=C_DIM):
    x, y = pos
    for k, d in items:
        r = text(surf, k, (x, y), size, C_ACC2)
        x = r.right + 6
        r = text(surf, d, (x, y), size, color)
        x = r.right + gap
    return x
