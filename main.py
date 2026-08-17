# -*- coding: utf-8 -*-
"""立方之蛇 CUBE SERPENT —— 三维贪吃蛇。

入口。console=False 打包时任何在 set_mode 之前抛的异常都表现为「双击没反应」，
所以这里把 stdout 兜底、把 App() 构造也包进 try、失败弹 MessageBox 并写日志。
"""
import os
import sys
import math
import random
import traceback

# --- console=False 下 sys.stdout 可能是 None，任何 print 都会炸 -------------
class _Null(object):
    def write(self, *a):
        return 0

    def flush(self):
        pass

    def isatty(self):
        return False


if sys.stdout is None:
    sys.stdout = _Null()
if sys.stderr is None:
    sys.stderr = _Null()

if getattr(sys, "frozen", False):
    os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
BASE = os.path.dirname(os.path.abspath(__file__))
if BASE not in sys.path:
    sys.path.insert(0, BASE)

import pygame

from core import levels as LV
from core.audio import Audio
from core.boss import BOSSES, BOSS_ACHV
from core.config import (C_ACC, C_ACC2, C_BAD, C_DIM, C_OK, C_PANEL, C_TEXT,
                         DIFFS, DIFF_NAMES, DIFF_ORDER, GAME_NAME_EN,
                         GAME_NAME_ZH, RUNES, RUNE_KEYS, VERSION, BG, BG2,
                         t as T, rune_desc, rune_name)
from core.render3d import Renderer
from core.save import ACHIEVEMENTS, Profile, achv_desc, achv_name
from core.world import World
from ui import fonts, hud
from ui.widgets import Menu, bar, key_hint, panel, stars, text, wrap_text

W0, H0 = 1280, 740


# ==================================================================== 场景基类
class Scene:
    def __init__(self, app):
        self.app = app

    def enter(self):
        pass

    def handle(self, ev):
        pass

    def update(self, dt):
        pass

    def draw(self, surf):
        pass


def backdrop(surf, t, cells=True):
    W, H = surf.get_size()
    surf.fill(BG)
    band = pygame.Surface((1, H))
    for y in range(H):
        k = y / max(1, H - 1)
        c = (int(BG[0] + (BG2[0] - BG[0]) * k),
             int(BG[1] + (BG2[1] - BG[1]) * k),
             int(BG[2] + (BG2[2] - BG[2]) * k))
        band.set_at((0, y), c)
    surf.blit(pygame.transform.scale(band, (W, H)), (0, 0))


# ==================================================================== 标题
class TitleScene(Scene):
    def __init__(self, app):
        Scene.__init__(self, app)
        self.t = 0.0
        self.demo = None
        self._build()

    def _build(self):
        en = self.app.prof.en
        items = [
            dict(label=T("mode_level", en), key="level", desc=T("mode_desc_level", en)),
            dict(label=T("mode_free", en), key="free", desc=T("mode_desc_free", en)),
            dict(label=T("mode_ai", en), key="ai", desc=T("mode_desc_ai", en)),
            dict(label=T("mode_boss", en), key="boss", desc=T("mode_desc_boss", en)),
            dict(label=T("guide", en), key="guide"),
            dict(label=T("records", en), key="records"),
            dict(label=T("settings", en), key="settings"),
            dict(label=T("quit", en), key="quit"),
        ]
        self.menu = Menu(items, 96, 268, gap=42, size=26, width=340)

    def enter(self):
        self._build()
        # 背景放一个自动演示的世界
        try:
            spec = dict(n=13, style="pillars", density=1, ai=2, ai_tier="normal",
                        crystals=10, items=True, speed=5.4, goal=None, lives=99)
            self.demo = World(self.app, "free", spec)
            from core.ai import SnakeAI
            self.demo.player.ai = SnakeAI("normal", 0)
            self.demo.cam_zoom = 1.05
        except Exception:
            self.demo = None

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        a = self.app
        if ev.key in (pygame.K_UP, pygame.K_w):
            if self.menu.move(-1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            if self.menu.move(1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE, pygame.K_KP_ENTER):
            a.audio.play("ok")
            self._go(self.menu.current()["key"])
        elif ev.key == pygame.K_ESCAPE:
            a.running = False

    def _go(self, k):
        a = self.app
        if k == "quit":
            a.running = False
        elif k == "level":
            a.push(LevelSelect(a))
        elif k == "free":
            a.push(FreeSetup(a))
        elif k == "ai":
            a.push(AISetup(a))
        elif k == "boss":
            a.push(BossSelect(a))
        elif k == "settings":
            a.push(SettingsScene(a))
        elif k == "guide":
            a.push(GuideScene(a))
        elif k == "records":
            a.push(RecordScene(a))

    def update(self, dt):
        self.t += dt
        self.menu.update(dt)
        if self.demo:
            try:
                self.demo.update(dt, None)
                self.demo.update_camera(dt)
                if not self.demo.player.alive and self.demo.respawn_timer <= 0:
                    self.demo.lives = 99
                    self.demo._respawn_player()
            except Exception:
                self.demo = None

    def draw(self, surf):
        backdrop(surf, self.t)
        if self.demo:
            try:
                self.demo.draw(self.app.rr)
                self.app.rr.render(surf)
                s = pygame.Surface(surf.get_size(), pygame.SRCALPHA)
                s.fill((9, 11, 20, 120))
                surf.blit(s, (0, 0))
            except Exception:
                pass
        en = self.app.prof.en
        W, H = surf.get_size()
        text(surf, GAME_NAME_EN, (94, 96), 78, (34, 52, 88), bold=True)
        text(surf, T("title", en), (96, 150), 62, C_TEXT, bold=True)
        text(surf, T("subtitle", en), (100, 226), 20, C_ACC)
        pygame.draw.line(surf, (48, 62, 96), (96, 254), (470, 254), 1)
        self.menu.draw(surf)
        text(surf, "v%s" % VERSION, (W - 18, H - 30), 15, (70, 80, 106), "topright")
        key_hint(surf, [("↑↓", ""), ("Enter", T("start", en)), ("Esc", T("quit", en))],
                 (96, H - 40))


# ==================================================================== 闯关选择
class LevelSelect(Scene):
    def __init__(self, app):
        Scene.__init__(self, app)
        self.ch = 1
        self.lv = 1
        self.t = 0.0
        p = app.prof
        for c in range(1, 7):
            for l in range(1, 7):
                if p.unlocked(c, l) and p.star(c, l) == 0:
                    self.ch, self.lv = c, l
                    return

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        a = self.app
        if ev.key == pygame.K_ESCAPE:
            a.pop()
            return
        if ev.key in (pygame.K_LEFT, pygame.K_a):
            self.lv -= 1
            if self.lv < 1:
                self.lv = LV.PER_CHAPTER
                self.ch = max(1, self.ch - 1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_RIGHT, pygame.K_d):
            self.lv += 1
            if self.lv > LV.PER_CHAPTER:
                self.lv = 1
                self.ch = min(len(LV.CHAPTERS), self.ch + 1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_UP, pygame.K_w):
            self.ch = max(1, self.ch - 1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            self.ch = min(len(LV.CHAPTERS), self.ch + 1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            if a.prof.unlocked(self.ch, self.lv):
                a.audio.play("ok")
                spec = dict(LV.get(self.ch, self.lv))
                spec["_ch"] = self.ch
                spec["_lv"] = self.lv
                a.push(GameScene(a, "level", spec))
            else:
                a.audio.play("no")

    def update(self, dt):
        self.t += dt

    def draw(self, surf):
        backdrop(surf, self.t)
        en = self.app.prof.en
        W, H = surf.get_size()
        p = self.app.prof
        text(surf, T("mode_level", en), (60, 44), 40, C_TEXT, bold=True)
        text(surf, "%s  %d / %d" % ("★", p.total_stars(), LV.TOTAL_STARS),
             (W - 60, 52), 24, C_ACC2, "topright")
        y = 120
        for c in range(1, len(LV.CHAPTERS) + 1):
            unlocked_ch = (c == 1) or p.chapter_done(c - 1)
            col = C_TEXT if unlocked_ch else (70, 78, 100)
            text(surf, "%s%d · %s" % (T("chapter", en), c, LV.chapter_name(c, en)),
                 (60, y), 22, C_ACC if c == self.ch else col, bold=(c == self.ch))
            x = 300
            for l in range(1, LV.PER_CHAPTER + 1):
                spec = LV.get(c, l)
                sel = (c == self.ch and l == self.lv)
                ok = p.unlocked(c, l)
                st = p.star(c, l)
                rect = pygame.Rect(x, y - 8, 118, 52)
                if sel:
                    pygame.draw.rect(surf, (36, 48, 80), rect, border_radius=8)
                    pygame.draw.rect(surf, C_ACC, rect, 2, border_radius=8)
                else:
                    pygame.draw.rect(surf, (24, 30, 52), rect, border_radius=8)
                nm = LV.level_name(c, l, en)
                if spec.get("boss") is not None:
                    nm = "☠ " + nm
                text(surf, nm if ok else "🔒", (x + 59, y - 4), 17,
                     C_TEXT if ok else (90, 96, 118), "midtop")
                if ok:
                    stars(surf, (x + 30, y + 30), st, 3, 8, 4)
                x += 126
            y += 74
        # 详情
        spec = LV.get(self.ch, self.lv)
        panel(surf, (60, H - 168, W - 120, 140), 200)
        text(surf, "%d-%d  %s" % (self.ch, self.lv, LV.level_name(self.ch, self.lv, en)),
             (84, H - 152), 26, C_TEXT, bold=True)
        text(surf, "%s: %s" % (T("goal", en), LV.goal_text(spec, en)),
             (84, H - 118), 19, C_ACC)
        info = []
        info.append("%s %d³" % (T("arena", en), spec["n"]))
        if spec.get("ai"):
            info.append("AI x%d" % spec["ai"])
        if spec.get("turrets"):
            info.append("炮台 x%d" % spec["turrets"] if not en else "Turrets x%d" % spec["turrets"])
        if spec.get("drones"):
            info.append("无人机 x%d" % spec["drones"] if not en else "Drones x%d" % spec["drones"])
        if spec.get("crystals"):
            info.append("晶簇 x%d" % spec["crystals"] if not en else "Crystals x%d" % spec["crystals"])
        if spec.get("spikes"):
            info.append("尖刺" if not en else "Spikes")
        if spec.get("wrap"):
            info.append(T("wrap", en))
        text(surf, "   ".join(info), (84, H - 92), 17, C_DIM)
        hint = spec.get("hint_en" if en else "hint_zh")
        if hint:
            wrap_text(surf, hint, (84, H - 64), W - 200, 17, (150, 176, 210), 3)
        key_hint(surf, [("←→", ""), ("↑↓", ""), ("Enter", T("start", en)),
                        ("Esc", T("back", en))], (60, H - 24))


# ==================================================================== 自由/对战
class _Setup(Scene):
    title_key = "mode_free"
    mode = "free"

    def __init__(self, app):
        Scene.__init__(self, app)
        self.t = 0.0
        self.menu = self._make()

    def _make(self):
        return Menu([], 60, 140)

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        a = self.app
        m = self.menu
        if ev.key == pygame.K_ESCAPE:
            self._save()
            a.pop()
        elif ev.key in (pygame.K_UP, pygame.K_w):
            if m.move(-1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            if m.move(1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_LEFT, pygame.K_a):
            if m.cycle(-1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_RIGHT, pygame.K_d):
            if m.cycle(1):
                a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            it = m.current()
            if it.get("kind") == "go":
                a.audio.play("ok")
                self._save()
                a.push(GameScene(a, self.mode, self._spec()))
            else:
                m.cycle(1)
                a.audio.play("mv")

    def _save(self):
        pass

    def _spec(self):
        return {}

    def update(self, dt):
        self.t += dt
        self.menu.update(dt)

    def draw(self, surf):
        backdrop(surf, self.t)
        en = self.app.prof.en
        W, H = surf.get_size()
        text(surf, T(self.title_key, en), (60, 44), 40, C_TEXT, bold=True)
        self.menu.draw(surf)
        key_hint(surf, [("↑↓", ""), ("←→", ""), ("Enter", T("start", en)),
                        ("Esc", T("back", en))], (60, H - 34))


class FreeSetup(_Setup):
    title_key = "mode_free"
    mode = "free"

    def _make(self):
        en = self.app.prof.en
        o = self.app.prof.data["free_opts"]
        yn = lambda v: T("on", en) if v else T("off", en)
        items = [
            dict(label=T("arena", en), kind="opt", value=o.get("size", 13),
                 opts=[11, 13, 15, 17, 19], display=lambda v: "%d³" % v),
            dict(label=T("obstacles", en), kind="opt", value=o.get("obstacles", 1),
                 opts=[0, 1, 2, 3],
                 display=lambda v: ["无", "少", "中", "多"][v] if not en
                 else ["None", "Few", "Some", "Many"][v]),
            dict(label=T("wrap", en), kind="opt", value=bool(o.get("wrap")),
                 opts=[False, True], display=yn),
            dict(label=T("ai_count", en), kind="opt", value=int(o.get("ai", 0)),
                 opts=[0, 1, 2, 3], display=str),
            dict(label=T("items", en), kind="opt", value=bool(o.get("items", True)),
                 opts=[True, False], display=yn),
            dict(label="敌人" if not en else "Enemies", kind="opt",
                 value=bool(o.get("hazards", True)), opts=[True, False], display=yn),
            dict(label=T("difficulty", en), kind="opt",
                 value=self.app.prof.s.get("difficulty", "normal"), opts=DIFF_ORDER,
                 display=lambda v: DIFF_NAMES[v][1 if en else 0]),
            dict(label=T("start", en), kind="go"),
        ]
        return Menu(items, 70, 150, gap=52, size=25, width=520)

    def _save(self):
        v = [it.get("value") for it in self.menu.items]
        o = self.app.prof.data["free_opts"]
        o["size"], o["obstacles"], o["wrap"] = v[0], v[1], v[2]
        o["ai"], o["items"], o["hazards"] = v[3], v[4], v[5]
        self.app.prof.s["difficulty"] = v[6]
        self.app.prof.save()

    def _spec(self):
        self._save()
        o = self.app.prof.data["free_opts"]
        d = int(o["obstacles"])
        style = ["empty", "pillars", "rings", "tunnels"][d]
        haz = bool(o["hazards"])
        return dict(n=int(o["size"]), style=style, density=d, wrap=bool(o["wrap"]),
                    ai=int(o["ai"]), ai_tier=self.app.prof.s.get("difficulty", "normal"),
                    crystals=10 if haz else 0, turrets=3 if haz else 0,
                    drones=2 if haz else 0, spikes=0,
                    items=bool(o["items"]), speed=6.2, goal=None, lives=3, par=1e9)


class AISetup(_Setup):
    title_key = "mode_ai"
    mode = "ai"

    def _make(self):
        en = self.app.prof.en
        items = [
            dict(label=T("ai_count", en), kind="opt", value=2, opts=[1, 2, 3],
                 display=str),
            dict(label=T("arena", en), kind="opt", value=15,
                 opts=[13, 15, 17], display=lambda v: "%d³" % v),
            dict(label=T("obstacles", en), kind="opt", value=1, opts=[0, 1, 2],
                 display=lambda v: ["无", "少", "中"][v] if not en
                 else ["None", "Few", "Some"][v]),
            dict(label=T("difficulty", en), kind="opt",
                 value=self.app.prof.s.get("difficulty", "normal"), opts=DIFF_ORDER,
                 display=lambda v: DIFF_NAMES[v][1 if en else 0]),
            dict(label=T("start", en), kind="go"),
        ]
        return Menu(items, 70, 150, gap=52, size=25, width=520)

    def _spec(self):
        v = [it.get("value") for it in self.menu.items]
        self.app.prof.s["difficulty"] = v[3]
        self.app.prof.save()
        d = int(v[2])
        return dict(n=int(v[1]), style=["empty", "pillars", "rings"][d], density=d,
                    ai=int(v[0]), ai_tier=v[3], crystals=8, items=True,
                    speed=6.4, goal=("duel", int(v[0])), lives=1, par=1e9)


class BossSelect(_Setup):
    title_key = "mode_boss"
    mode = "boss"

    def _make(self):
        en = self.app.prof.en
        items = []
        for i, b in enumerate(BOSSES):
            items.append(dict(label="%d. %s" % (i + 1, b.name_en if en else b.name_zh),
                              kind="go", value=i,
                              desc=(b.intro_en if en else b.intro_zh)))
        items.append(dict(label="连续挑战（四连）" if not en else "Boss Rush (all four)",
                          kind="go", value=-1,
                          desc="一命不换，四位首领连打" if not en else "All four in one run"))
        return Menu(items, 70, 160, gap=64, size=26, width=560)

    def _spec(self):
        it = self.menu.current()
        idx = it["value"]
        rush = (idx < 0)
        spec = dict(n=15 if not rush else 15, style="empty", density=0,
                    boss=(0 if rush else idx), crystals=8, items=True,
                    speed=6.6, goal=("boss", 0), lives=3 if rush else 3,
                    par=1e9, rush=rush)
        return spec


# ==================================================================== 设置
class SettingsScene(_Setup):
    title_key = "settings"

    def _make(self):
        p = self.app.prof
        en = p.en
        yn = lambda v: T("on", en) if v else T("off", en)
        items = [
            dict(label=T("language", en), kind="opt", value=bool(p.s["lang_en"]),
                 opts=[False, True], display=lambda v: "English" if v else "中文",
                 on_change=self._lang),
            dict(label=T("difficulty", en), kind="opt", value=p.s["difficulty"],
                 opts=DIFF_ORDER, display=lambda v: DIFF_NAMES[v][1 if en else 0]),
            dict(label=T("volume", en), kind="opt", value=int(p.s["volume"] * 10),
                 opts=list(range(0, 11)), display=lambda v: "%d%%" % (v * 10),
                 on_change=self._vol),
            dict(label=T("sfx", en), kind="opt", value=bool(p.s["sfx"]),
                 opts=[True, False], display=yn, on_change=self._sfx),
            dict(label="默认俯角" if not en else "Camera tilt", kind="opt",
                 value=int(p.s.get("tilt", 36)), opts=[24, 30, 36, 44, 55],
                 display=lambda v: "%d°" % v),
            dict(label="视野 FOV" if not en else "Field of view", kind="opt",
                 value=int(p.s.get("fov", 68)), opts=[58, 64, 68, 74, 82],
                 display=lambda v: "%d°" % v),
            dict(label="换层键提示" if not en else "Layer key hints", kind="opt",
                 value=bool(p.s.get("hint_layer", True)), opts=[True, False],
                 display=yn),
            dict(label=T("back", en), kind="go"),
        ]
        return Menu(items, 70, 150, gap=52, size=25, width=520)

    def _lang(self, v):
        self.app.prof.s["lang_en"] = bool(v)
        self.app.prof.save()
        self.menu = self._make()

    def _vol(self, v):
        self.app.audio.set_volume(v / 10.0)
        self.app.prof.s["volume"] = v / 10.0

    def _sfx(self, v):
        self.app.audio.sfx_on = bool(v)
        self.app.prof.s["sfx"] = bool(v)

    def handle(self, ev):
        if ev.type == pygame.KEYDOWN and ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            it = self.menu.current()
            if it.get("kind") == "go":
                self._save()
                self.app.audio.play("ok")
                self.app.pop()
                return
        _Setup.handle(self, ev)

    def _save(self):
        p = self.app.prof
        v = [it.get("value") for it in self.menu.items]
        p.s["lang_en"] = bool(v[0])
        p.s["difficulty"] = v[1]
        p.s["volume"] = v[2] / 10.0
        p.s["sfx"] = bool(v[3])
        p.s["tilt"] = int(v[4])
        p.s["fov"] = int(v[5])
        p.s["hint_layer"] = bool(v[6])
        self.app.rr.fov = float(p.s["fov"])
        self.app.rr.resize((self.app.rr.w, self.app.rr.h))
        p.save()

    def _spec(self):
        return {}


# ==================================================================== 说明
class GuideScene(Scene):
    def __init__(self, app):
        Scene.__init__(self, app)
        self.page = 0
        self.t = 0.0
        self.pages = 3

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        if ev.key == pygame.K_ESCAPE:
            self.app.pop()
        elif ev.key in (pygame.K_RIGHT, pygame.K_d, pygame.K_SPACE, pygame.K_RETURN):
            self.page = (self.page + 1) % self.pages
            self.app.audio.play("mv")
        elif ev.key in (pygame.K_LEFT, pygame.K_a):
            self.page = (self.page - 1) % self.pages
            self.app.audio.play("mv")

    def update(self, dt):
        self.t += dt

    def draw(self, surf):
        backdrop(surf, self.t)
        en = self.app.prof.en
        W, H = surf.get_size()
        text(surf, T("guide", en), (60, 44), 40, C_TEXT, bold=True)
        text(surf, "%d / %d" % (self.page + 1, self.pages), (W - 60, 56), 20,
             C_DIM, "topright")
        if self.page == 0:
            self._p0(surf, en, W, H)
        elif self.page == 1:
            self._p1(surf, en, W, H)
        else:
            self._p2(surf, en, W, H)
        key_hint(surf, [("←→", ""), ("Esc", T("back", en))], (60, H - 34))

    def _p0(self, surf, en, W, H):
        rows = [
            ("W A S D  ←↑↓→", "在当前层内移动（屏幕方向 = 实际方向）",
             "Move within the layer (screen = world)"),
            ("Space / E", "上升一层", "Rise one layer"),
            ("Q / Ctrl", "下降一层", "Descend one layer"),
            ("J / L", "整个场地转 90°（只有你按才会转）",
             "Rotate the arena 90 degrees"),
            ("I / K", "抬高 / 压低俯角", "Tilt camera"),
            ("+ / -", "拉近 / 拉远", "Zoom"),
            ("Esc", "暂停菜单", "Pause menu"),
            ("Shift Shift", "作弊台（连按两下）", "Cheat console (double tap)"),
        ]
        y = 130
        for k, zh, e in rows:
            text(surf, k, (80, y), 22, C_ACC2, bold=True)
            text(surf, e if en else zh, (280, y), 21, C_TEXT)
            y += 40
        panel(surf, (60, y + 10, W - 120, 140), 200)
        tip_zh = ("这个游戏是「平面贪吃蛇 + 一个可以数出来的第三轴」。\n"
                  "相机固定不动，你按的方向就是屏幕上看到的方向，没有任何换算。\n"
                  "第三轴只用两个键：上一层、下一层。左边的竖条告诉你自己在哪层、"
                  "果实在哪层——先看条，再动手。\n"
                  "比你高的东西会缩成小点（免得挡住你脚下），比你低的会压暗。")
        tip_en = ("This is 2D snake plus one countable third axis.\n"
                  "The camera never moves on its own: the direction you press is the "
                  "direction on screen.\n"
                  "The third axis is just two keys. The left strip shows which layer "
                  "you and the food are on.\n"
                  "Things above you shrink to dots so they don't block your view; "
                  "things below dim out.")
        wrap_text(surf, tip_en if en else tip_zh, (84, y + 28), W - 170, 19, C_ACC)

    def _p1(self, surf, en, W, H):
        text(surf, "符文 · 12 种" if not en else "Runes (12)", (60, 108), 26, C_ACC)
        x, y = 70, 150
        for i, k in enumerate(RUNE_KEYS):
            info = RUNES[k]
            col = info[2]
            pygame.draw.rect(surf, col, (x, y + 4, 16, 16), border_radius=3)
            text(surf, rune_name(k, en), (x + 26, y), 21, C_TEXT, bold=True)
            text(surf, rune_desc(k, en), (x + 130, y + 2), 18, C_DIM)
            y += 42
            if i == 5:
                x, y = W // 2 + 20, 150
        panel(surf, (60, H - 150, W - 120, 100), 200)
        s_zh = ("符文来自三处：随机刷新、击碎蓝色晶簇、以及某些敌人掉落。\n"
                "「火力」会一直保留到本关结束，所以开局先找晶簇打是有回报的。")
        s_en = ("Runes come from random spawns, shattered crystals and some enemies.\n"
                "Power stays for the whole level — farming crystals early pays off.")
        wrap_text(surf, s_en if en else s_zh, (84, H - 132), W - 170, 19, C_ACC)

    def _p2(self, surf, en, W, H):
        text(surf, "规则" if not en else "Rules", (60, 108), 26, C_ACC)
        rows_zh = [
            ("撞外壁 / 障碍 / 任何蛇身", "立刻掉一条命并原地复位"),
            ("红色尖刺", "护盾挡不住，只有相位能过"),
            ("中弹 / 撞无人机", "掉一条命，随后 1.6 秒无敌，火力 -1"),
            ("护盾", "优先顶掉一次致命判定，可叠 3 层"),
            ("相位", "唯一能穿外壁的效果，穿出去从对面回来"),
            ("金苹果", "限时 12 秒，吃到 +5 节、清空敌弹、2 秒无敌"),
            ("连击", "5 秒内连续进食，每层 +10% 得分"),
            ("你的炮", "自动向正前方开火，只有场上有目标时才开"),
        ]
        rows_en = [
            ("Wall / obstacle / any body", "Lose a life and respawn"),
            ("Red spikes", "Shields don't help. Only Phase does"),
            ("Bullet / drone contact", "Lose a life, 1.6s invulnerable, Power -1"),
            ("Shield", "Absorbs one lethal hit, stacks to 3"),
            ("Phase", "The only way through the outer walls"),
            ("Golden apple", "12s window: +5 length, clears bullets, 2s invuln"),
            ("Combo", "Eat within 5s: +10% score per stack"),
            ("Your gun", "Auto-fires forward when targets exist"),
        ]
        y = 150
        for a, b in (rows_en if en else rows_zh):
            text(surf, a, (80, y), 20, C_ACC2)
            text(surf, b, (400, y), 20, C_TEXT)
            y += 38


# ==================================================================== 记录
class RecordScene(Scene):
    def __init__(self, app):
        Scene.__init__(self, app)
        self.t = 0.0
        self.scroll = 0

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        if ev.key == pygame.K_ESCAPE:
            self.app.pop()
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            self.scroll = min(self.scroll + 40, 900)
        elif ev.key in (pygame.K_UP, pygame.K_w):
            self.scroll = max(0, self.scroll - 40)

    def update(self, dt):
        self.t += dt

    def draw(self, surf):
        backdrop(surf, self.t)
        p = self.app.prof
        en = p.en
        W, H = surf.get_size()
        text(surf, T("records", en), (60, 44), 40, C_TEXT, bold=True)
        c = p.data.get("counters", {})
        line = [
            ("★", "%d / %d" % (p.total_stars(), LV.TOTAL_STARS)),
            (T("best", en) + " " + T("mode_free", en), str(p.best("free"))),
            (T("best", en) + " " + T("mode_ai", en), str(p.best("ai"))),
            (T("best", en) + " " + T("mode_boss", en), str(p.best("boss"))),
            ("果实" if not en else "Food", str(c.get("eat", 0))),
            ("金苹果" if not en else "Golden", str(c.get("gold", 0))),
            ("击败 AI" if not en else "AI killed", str(c.get("ai_kill", 0))),
        ]
        x = 60
        for k, v in line:
            panel(surf, (x, 100, 158, 62), 190)
            text(surf, k, (x + 12, 108), 15, C_DIM)
            text(surf, v, (x + 12, 128), 24, C_ACC2, bold=True)
            x += 166
        text(surf, "成就 %d / %d" % (len(p.data["achv"]), len(ACHIEVEMENTS))
             if not en else "Achievements %d / %d" % (len(p.data["achv"]), len(ACHIEVEMENTS)),
             (60, 182), 24, C_ACC)
        clip = pygame.Rect(50, 214, W - 100, H - 264)
        old = surf.get_clip()
        surf.set_clip(clip)
        y = 218 - self.scroll
        col_w = (W - 130) // 2
        for i, (aid, zh, e, desc) in enumerate(ACHIEVEMENTS):
            cx = 60 + (i % 2) * (col_w + 10)
            cy = y + (i // 2) * 44
            got = p.has(aid)
            pygame.draw.rect(surf, (28, 36, 60) if got else (18, 22, 36),
                             (cx, cy, col_w, 38), border_radius=6)
            if got:
                pygame.draw.rect(surf, C_ACC2, (cx, cy, 3, 38))
            text(surf, (e if en else zh), (cx + 14, cy + 4), 19,
                 C_TEXT if got else (74, 82, 104), bold=got)
            text(surf, desc if not en else "", (cx + 150, cy + 8), 16,
                 C_DIM if got else (56, 62, 82))
        surf.set_clip(old)
        key_hint(surf, [("↑↓", ""), ("Esc", T("back", en))], (60, H - 34))


# ==================================================================== 游戏
class GameScene(Scene):
    def __init__(self, app, mode, spec):
        Scene.__init__(self, app)
        self.mode = mode
        self.spec = spec
        self.world = World(app, mode, spec)
        self.paused = False
        self.pause_menu = None
        self.shift_t = 0.0
        self.cheat = None
        self.hint_timer = 4.5 if spec.get("hint_zh") else 0.0
        self.rush_idx = int(spec.get("boss", 0)) if spec.get("rush") else -1
        self.rush_hits = 0
        self.result_pushed = False
        app.rr.fog_far = spec.get("n", 13) * 3.4
        app.rr.fog_near = spec.get("n", 13) * 0.85

    # ------------------------------------------------------------ 输入
    def handle(self, ev):
        a = self.app
        w = self.world
        if ev.type != pygame.KEYDOWN:
            return
        if self.cheat is not None:
            self._cheat_key(ev)
            return
        if self.paused:
            self._pause_key(ev)
            return
        if ev.key in (pygame.K_LSHIFT, pygame.K_RSHIFT):
            now = pygame.time.get_ticks() / 1000.0
            if now - self.shift_t < 0.45:
                self.cheat = 0
                a.audio.play("ok")
            self.shift_t = now
            return
        if ev.key == pygame.K_ESCAPE:
            self._open_pause()
            return
        if ev.key == pygame.K_SPACE:
            self.paused = True
            self._open_pause()
            return
        if ev.key in (pygame.K_j, pygame.K_COMMA):
            if w.rotate_view(-1):
                a.audio.play("mv")
            return
        if ev.key in (pygame.K_l, pygame.K_PERIOD):
            if w.rotate_view(1):
                a.audio.play("mv")
            return
        if ev.key == pygame.K_i:
            w.cam_pitch = min(1.35, w.cam_pitch + 0.11)
            return
        if ev.key == pygame.K_k:
            w.cam_pitch = max(0.22, w.cam_pitch - 0.11)
            return
        if ev.key in (pygame.K_MINUS, pygame.K_KP_MINUS):
            w.cam_zoom = min(1.6, w.cam_zoom + 0.1)
            return
        if ev.key in (pygame.K_EQUALS, pygame.K_PLUS, pygame.K_KP_PLUS):
            w.cam_zoom = max(0.6, w.cam_zoom - 0.1)
            return
        if ev.key == pygame.K_r and w.finished:
            self._restart()
            return
        w.handle_key(ev.key, pygame)

    def _open_pause(self):
        en = self.app.prof.en
        self.paused = True
        items = [
            dict(label=T("resume", en), key="resume"),
            dict(label=T("restart", en), key="restart"),
            dict(label=T("guide", en), key="guide"),
            dict(label=T("to_menu", en), key="menu"),
        ]
        self.pause_menu = Menu(items, self.app.screen.get_width() // 2, 320,
                               gap=48, size=28, center=True)
        self.app.audio.play("mv")

    def _pause_key(self, ev):
        a = self.app
        m = self.pause_menu
        if ev.key == pygame.K_ESCAPE or ev.key == pygame.K_SPACE:
            self.paused = False
            return
        if ev.key in (pygame.K_UP, pygame.K_w):
            m.move(-1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            m.move(1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            k = m.current()["key"]
            a.audio.play("ok")
            if k == "resume":
                self.paused = False
            elif k == "restart":
                self._restart()
            elif k == "guide":
                a.push(GuideScene(a))
                self.paused = False
            elif k == "menu":
                a.prof.save()
                a.pop()

    def _restart(self):
        self.world = World(self.app, self.mode, self.spec)
        self.paused = False
        self.result_pushed = False
        self.hint_timer = 4.5 if self.spec.get("hint_zh") else 0.0

    # ------------------------------------------------------------ 作弊台
    CHEATS = [
        ("解锁全部关卡", "Unlock all levels", "unlock"),
        ("生命 +3", "Lives +3", "life"),
        ("火力拉满", "Max power", "power"),
        ("给一个随机符文", "Random rune", "rune"),
        ("立刻过关", "Clear level", "win"),
        ("召唤金苹果", "Spawn golden apple", "gold"),
        ("清空场上敌人", "Clear enemies", "clear"),
        ("关闭", "Close", "close"),
    ]

    def _cheat_key(self, ev):
        a = self.app
        if ev.key == pygame.K_ESCAPE:
            self.cheat = None
            return
        if ev.key in (pygame.K_UP, pygame.K_w):
            self.cheat = (self.cheat - 1) % len(self.CHEATS)
            a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            self.cheat = (self.cheat + 1) % len(self.CHEATS)
            a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            self._do_cheat(self.CHEATS[self.cheat][2])

    def _do_cheat(self, k):
        a = self.app
        w = self.world
        a.audio.play("ok")
        if k == "unlock":
            for c in range(1, 7):
                for l in range(1, 7):
                    if a.prof.star(c, l) == 0:
                        a.prof.set_star(c, l, 1)
            a.prof.save()
            w.banner("已解锁全部关卡", "ALL LEVELS UNLOCKED", C_ACC2, 2.0)
        elif k == "life":
            w.lives += 3
        elif k == "power":
            w.player.weapon = 5
        elif k == "rune":
            w.apply_rune(w.player, random.choice(RUNE_KEYS))
        elif k == "win":
            if w.boss:
                w.boss.hp = 0
                w.boss.dead = True
                w._boss_down()
            w.finish("win")
        elif k == "gold":
            w.spawn_gold()
        elif k == "clear":
            w.turrets.clear()
            w.drones.clear()
            w.bullets.clear()
        self.cheat = None

    # ------------------------------------------------------------ 更新
    def update(self, dt):
        a = self.app
        w = self.world
        if self.hint_timer > 0:
            self.hint_timer -= dt
        if self.paused or self.cheat is not None:
            if self.pause_menu:
                self.pause_menu.update(dt)
            return
        keys = pygame.key.get_pressed()
        w.update(dt, keys)
        w.update_camera(dt, keys, pygame)
        if w.finished and not self.result_pushed:
            w.finish_timer += 0
            if w.finish_timer > 1.0 or True:
                self._on_finish()

    def _on_finish(self):
        a = self.app
        w = self.world
        # 首领连战：还有下一个就直接续
        if self.spec.get("rush") and w.finished == "win" and self.rush_idx < len(BOSSES) - 1:
            self.rush_idx += 1
            a.prof.unlock(BOSS_ACHV[self.rush_idx - 1])
            score = w.player.score
            lives = w.lives
            weapon = w.player.weapon
            spec = dict(self.spec)
            spec["boss"] = self.rush_idx
            self.world = World(a, "boss", spec)
            self.world.player.score = score
            self.world.lives = lives
            self.world.player.weapon = weapon
            self.result_pushed = False
            return
        self.result_pushed = True
        # 记录
        if w.finished == "win":
            if self.mode == "level":
                ch, lv = self.spec.get("_ch", 1), self.spec.get("_lv", 1)
                st = w.stars()
                a.prof.set_star(ch, lv, st)
                if w.no_damage:
                    a.prof.unlock("no_hit_level")
                if a.prof.chapter_done(1):
                    a.prof.unlock("ch_1")
                if a.prof.chapter_done(6):
                    a.prof.unlock("ch_6")
                if self.spec.get("boss") is not None:
                    a.prof.unlock(BOSS_ACHV[int(self.spec["boss"])])
            elif self.mode == "boss":
                if self.spec.get("rush"):
                    a.prof.unlock(BOSS_ACHV[3])
                    if w.stats["deaths"] == 0:
                        a.prof.unlock("boss_rush")
                else:
                    a.prof.unlock(BOSS_ACHV[int(self.spec.get("boss", 0))])
            elif self.mode == "ai":
                a.prof.unlock("ai_win")
        a.prof.best(self.mode, w.player.score)
        a.prof.save()
        a.push(ResultScene(a, self, w))

    # ------------------------------------------------------------ 绘制
    def draw(self, surf):
        a = self.app
        w = self.world
        surf.fill(a.rr.fog_color)
        try:
            w.draw(a.rr)
            a.rr.render(surf)
        except Exception:
            traceback.print_exc()
        hud.draw(surf, w, a.rr, a)
        en = a.prof.en
        W, H = surf.get_size()
        if self.hint_timer > 0:
            hint = self.spec.get("hint_en" if en else "hint_zh")
            if hint:
                k = min(1.0, self.hint_timer / 1.2)
                bx = pygame.Rect(W // 2 - 340, H - 152, 680, 84)
                panel(surf, bx, int(200 * k))
                wrap_text(surf, hint, (bx.x + 20, bx.y + 14), bx.w - 40, 19,
                          (200, 220, 255))
        if self.paused and self.pause_menu:
            s = pygame.Surface((W, H), pygame.SRCALPHA)
            s.fill((8, 10, 18, 190))
            surf.blit(s, (0, 0))
            text(surf, T("paused", en), (W // 2, 210), 50, C_TEXT, "midtop", True)
            self.pause_menu.draw(surf)
        if self.cheat is not None:
            self._draw_cheat(surf)

    def _draw_cheat(self, surf):
        en = self.app.prof.en
        W, H = surf.get_size()
        s = pygame.Surface((W, H), pygame.SRCALPHA)
        s.fill((8, 10, 18, 200))
        surf.blit(s, (0, 0))
        panel(surf, (W // 2 - 220, 180, 440, 60 + len(self.CHEATS) * 40), 230)
        text(surf, "作弊台" if not en else "CHEATS", (W // 2, 196), 30, C_BAD,
             "midtop", True)
        y = 244
        for i, (zh, e, k) in enumerate(self.CHEATS):
            col = C_ACC if i == self.cheat else C_TEXT
            pre = "> " if i == self.cheat else "  "
            text(surf, pre + (e if en else zh), (W // 2 - 190, y), 22, col)
            y += 40


# ==================================================================== 结算
class ResultScene(Scene):
    def __init__(self, app, game, world):
        Scene.__init__(self, app)
        self.game = game
        self.w = world
        self.t = 0.0
        en = app.prof.en
        items = []
        if world.finished == "win" and game.mode == "level":
            ch, lv = game.spec.get("_ch", 1), game.spec.get("_lv", 1)
            nxt = (ch, lv + 1) if lv < LV.PER_CHAPTER else (ch + 1, 1)
            if nxt[0] <= len(LV.CHAPTERS):
                items.append(dict(label="下一关" if not en else "Next level", key="next"))
        items.append(dict(label=T("restart", en), key="retry"))
        items.append(dict(label=T("to_menu", en), key="menu"))
        self.menu = Menu(items, app.screen.get_width() // 2, 470, gap=46, size=26,
                         center=True)
        self.new_achv = list(app.prof.newly)
        app.prof.newly = []

    def handle(self, ev):
        if ev.type != pygame.KEYDOWN:
            return
        a = self.app
        m = self.menu
        if ev.key in (pygame.K_UP, pygame.K_w):
            m.move(-1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_DOWN, pygame.K_s):
            m.move(1)
            a.audio.play("mv")
        elif ev.key in (pygame.K_RETURN, pygame.K_SPACE):
            k = m.current()["key"]
            a.audio.play("ok")
            if k == "next":
                ch, lv = self.game.spec.get("_ch", 1), self.game.spec.get("_lv", 1)
                nxt = (ch, lv + 1) if lv < LV.PER_CHAPTER else (ch + 1, 1)
                spec = dict(LV.get(nxt[0], nxt[1]))
                spec["_ch"], spec["_lv"] = nxt
                a.pop()          # result
                a.pop()          # game
                a.push(GameScene(a, "level", spec))
            elif k == "retry":
                a.pop()
                self.game._restart()
            else:
                a.pop()
                a.pop()
        elif ev.key == pygame.K_ESCAPE:
            a.pop()
            a.pop()

    def update(self, dt):
        self.t += dt
        self.menu.update(dt)

    def draw(self, surf):
        self.game.draw(surf)
        W, H = surf.get_size()
        s = pygame.Surface((W, H), pygame.SRCALPHA)
        s.fill((8, 10, 18, 215))
        surf.blit(s, (0, 0))
        en = self.app.prof.en
        w = self.w
        win = (w.finished == "win")
        text(surf, T("cleared" if win else "game_over", en), (W // 2, 120), 60,
             C_OK if win else C_BAD, "midtop", True)
        if self.game.mode == "level":
            ch, lv = self.game.spec.get("_ch", 1), self.game.spec.get("_lv", 1)
            text(surf, "%d-%d  %s" % (ch, lv, LV.level_name(ch, lv, en)),
                 (W // 2, 190), 26, C_DIM, "midtop")
            if win:
                st = w.stars()
                x0 = W // 2 - 60
                stars(surf, (x0, 240), st, 3, 18, 14)
                cond = []
                cond.append(("完成" if not en else "Cleared", True))
                cond.append((("%.0f 秒内" % w.spec.get("par", 0)) if not en
                             else "Under %.0fs" % w.spec.get("par", 0),
                             w.time <= w.spec.get("par", 9e9)))
                cond.append(("无伤" if not en else "No damage", w.no_damage))
                y = 278
                for c, ok in cond:
                    text(surf, ("✔ " if ok else "✘ ") + c, (W // 2, y), 19,
                         C_OK if ok else (100, 108, 130), "midtop")
                    y += 26
        rows = [
            (T("score", en), str(w.player.score)),
            (T("length", en), str(len(w.player.cells))),
            (T("time", en), "%.1f\"" % w.time),
            ("果实" if not en else "Food", str(w.stats["eat"])),
            ("金苹果" if not en else "Golden", str(w.stats["gold"])),
            ("击杀" if not en else "Kills", str(w.stats["kill_enemy"] + w.stats["kill_ai"])),
        ]
        x = W // 2 - 330
        for k, v in rows:
            text(surf, k, (x, 372), 16, C_DIM)
            text(surf, v, (x, 392), 26, C_ACC2, bold=True)
            x += 112
        if self.new_achv:
            y = 428
            for aid in self.new_achv[:2]:
                text(surf, "★ " + achv_name(aid, en), (W // 2, y), 20, C_ACC2,
                     "midtop", True)
                y += 24
        self.menu.draw(surf)


# ==================================================================== App
class App:
    def __init__(self):
        pygame.init()
        self.prof = Profile()
        self.audio = Audio()
        self.audio.set_volume(self.prof.s.get("volume", 0.7))
        self.audio.sfx_on = bool(self.prof.s.get("sfx", True))
        flags = pygame.RESIZABLE | pygame.DOUBLEBUF
        self.screen = pygame.display.set_mode((W0, H0), flags)
        pygame.display.set_caption("%s  %s  v%s" % (GAME_NAME_ZH, GAME_NAME_EN, VERSION))
        self.clock = pygame.time.Clock()
        self.rr = Renderer((W0, H0), fov=float(self.prof.s.get("fov", 68)))
        self.scenes = []
        self.running = True
        self.show_fps = False
        self.push(TitleScene(self))

    def push(self, sc):
        self.scenes.append(sc)
        sc.enter()

    def pop(self):
        if len(self.scenes) > 1:
            self.scenes.pop()
            if isinstance(self.scenes[-1], TitleScene):
                self.scenes[-1].enter()
        else:
            self.running = False

    @property
    def scene(self):
        return self.scenes[-1]

    def run(self):
        while self.running:
            dt = min(0.05, self.clock.tick(60) / 1000.0)
            for ev in pygame.event.get():
                if ev.type == pygame.QUIT:
                    self.running = False
                elif ev.type == pygame.VIDEORESIZE:
                    self.screen = pygame.display.set_mode(
                        (max(880, ev.w), max(560, ev.h)),
                        pygame.RESIZABLE | pygame.DOUBLEBUF)
                    self.rr.resize(self.screen.get_size())
                elif ev.type == pygame.KEYDOWN and ev.key == pygame.K_F3:
                    self.show_fps = not self.show_fps
                else:
                    self.scene.handle(ev)
            self.scene.update(dt)
            self.scene.draw(self.screen)
            if self.show_fps:
                text(self.screen, "%.0f fps  %d faces" % (self.clock.get_fps(),
                                                          self.rr.stat_faces),
                     (10, self.screen.get_height() - 22), 15, (120, 200, 160))
            pygame.display.flip()
        self.prof.save()
        pygame.quit()


def _fatal(msg):
    try:
        p = os.path.join(os.path.expanduser("~"), "CubeSerpent-crash.log")
        with open(p, "w", encoding="utf-8") as f:
            f.write(msg)
    except Exception:
        p = "?"
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(
            0, ("立方之蛇启动失败 / Failed to start\n\n%s\n\n日志: %s"
                % (msg[-900:], p)), "CubeSerpent", 0x10)
    except Exception:
        sys.stderr.write(msg)


def main():
    try:
        app = App()
    except Exception:
        _fatal(traceback.format_exc())
        return 1
    try:
        app.run()
    except Exception:
        _fatal(traceback.format_exc())
        try:
            pygame.quit()
        except Exception:
            pass
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
