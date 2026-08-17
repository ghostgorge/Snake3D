# -*- coding: utf-8 -*-
"""游戏内 HUD。

三维贪吃蛇最容易让人迷失的是「东西在哪」，所以除了常规数值，这里还画了
两样东西：屏幕边缘的目标指向箭头，和右下角的三视图小地图。没有它们，
玩家会花大量时间在空盒子里乱转。
"""
import math

import numpy as np
import pygame

from core.config import (C_ACC, C_ACC2, C_BAD, C_DIM, C_OK, C_TEXT, FOOD_COL,
                         GOLD_COL, RUNES, t as T)
from core import levels as LV
from . import fonts
from .widgets import bar, panel, text


def draw(surf, world, rr, app):
    en = app.prof.en
    W, H = surf.get_size()
    p = world.player

    _layer_strip(surf, world, W, H)
    _minimap(surf, world, W, H)

    # ---------------- 左上：分数 / 长度 / 命
    panel(surf, (14, 12, 250, 96), 170)
    text(surf, "%s %d" % (T("score", en), p.score), (28, 22), 26, C_TEXT, bold=True)
    text(surf, "%s %d" % (T("length", en), len(p.cells)), (28, 54), 18, C_DIM)
    lx = 150
    text(surf, T("lives", en), (lx, 54), 18, C_DIM)
    lv = max(0, world.lives)
    for i in range(min(lv, 5)):
        pygame.draw.circle(surf, C_BAD, (lx + 44 + i * 14, 62), 5)
    if lv > 5:
        text(surf, "+%d" % (lv - 5), (lx + 44 + 5 * 14, 53), 15, C_BAD)
    if p.combo > 1:
        k = max(0.0, p.combo_timer / 5.0)
        text(surf, "x%d" % p.combo, (28, 78), 18, C_ACC2, bold=True)
        bar(surf, (70, 84, 170, 6), k, C_ACC2)

    # ---------------- 左下：状态效果
    y = H - 40
    if p.shield > 0:
        text(surf, ("Shield x%d" if en else "护盾 x%d") % p.shield, (20, y), 18,
             (120, 200, 255))
        y -= 24
    for key, tv in sorted(p.effects.items(), key=lambda kv: -kv[1]):
        info = RUNES.get(key)
        if not info:
            continue
        nm = info[1] if en else info[0]
        col = info[2]
        text(surf, "%s %.1f" % (nm, tv), (20, y), 18, col)
        bar(surf, (110, y + 6, 90, 5), min(1.0, tv / max(0.1, info[4] or 1)), col)
        y -= 24

    # ---------------- 右上：目标 / 时间 / 火力
    px = W - 264
    panel(surf, (px, 12, 250, 92), 170)
    spec = world.spec
    goal = spec.get("goal")
    if goal:
        txt, frac = _goal_progress(world, en)
        text(surf, txt, (px + 14, 22), 19, C_ACC)
        bar(surf, (px + 14, 46, 222, 7), frac, C_ACC)
    text(surf, "%s %.0f\"" % (T("time", en), world.time), (px + 14, 62), 17, C_DIM)
    text(surf, "%s %d" % (T("weapon", en), p.weapon), (px + 150, 62), 17, C_ACC2)
    # 金苹果倒计时
    g = next((f for f in world.foods if f.kind == "gold"), None)
    if g:
        text(surf, "%s %.1f" % (T("gold_in", en), g.ttl), (px + 14, 82), 17,
             GOLD_COL if g.ttl > 4 else C_BAD)
    else:
        text(surf, "%s %.0f" % (T("gold_in", en), max(0, world.gold_timer)),
             (px + 14, 82), 17, (150, 140, 90))

    # ---------------- 首领血条
    if world.boss and not world.boss.dead:
        b = world.boss
        bw = int(W * 0.5)
        bx = (W - bw) // 2
        nm = b.name_en if en else b.name_zh
        text(surf, "%s  ·  %d/%d" % (nm, b.phase, b.max_phase), (W // 2, 14), 20,
             (255, 190, 160), "midtop", True)
        bar(surf, (bx, 42, bw, 10), b.hp / max(1.0, b.max_hp), (255, 120, 110))

    # ---------------- 冒字
    for pos, s, col, life, mx in world.floats:
        pr = rr.project(pos)
        if pr is None:
            continue
        a = int(255 * min(1.0, life / mx * 1.6))
        text(surf, s, (pr[0], pr[1]), 20, col, "center", True, a)

    # ---------------- 大字提示
    by = H * 0.30
    for zh, e, col, life, mx in world.banners[-3:]:
        k = min(1.0, life / mx * 2.2)
        text(surf, e if en else zh, (W // 2, by), 42, col, "center", True,
             int(255 * k))
        by += 46

    # ---------------- 受击闪屏
    if world.hit_flash > 0:
        s = pygame.Surface((W, H), pygame.SRCALPHA)
        s.fill((255, 60, 60, int(70 * world.hit_flash)))
        surf.blit(s, (0, 0))
    if world.shrink_warn > 0:
        s = pygame.Surface((W, H), pygame.SRCALPHA)
        a = int(60 * abs(math.sin(world.time * 9)))
        pygame.draw.rect(s, (255, 80, 80, a), s.get_rect(), 26)
        surf.blit(s, (0, 0))


def _goal_progress(world, en):
    g = world.spec["goal"]
    k, v = g[0], g[1]
    st = world.stats
    cur = 0
    if k == "eat":
        cur = st["eat"]
    elif k == "length":
        cur = len(world.player.cells)
    elif k == "survive":
        cur = int(world.time)
    elif k == "kill_ai":
        cur = st["kill_ai"]
    elif k == "kill_enemy":
        cur = st["kill_enemy"]
    elif k == "crystal":
        cur = st["crystal"]
    elif k == "gold":
        cur = st["gold"]
    elif k == "duel":
        cur = v - sum(1 for s2 in world.snakes if s2 is not world.player and s2.alive)
    elif k == "boss":
        if world.boss:
            return (("Boss %d%%" if en else "首领 %d%%")
                    % int(100 * world.boss.hp / max(1, world.boss.max_hp)),
                    1.0 - world.boss.hp / max(1.0, world.boss.max_hp))
        return ("Boss", 0.0)
    return ("%s  %d/%d" % (LV.goal_text(world.spec, en), cur, v),
            min(1.0, cur / max(1, v)))


def _layer_strip(surf, world, W, H):
    """左侧竖条：整个层带的剖面。你在哪一层、果实在哪一层，一眼扫完。

    这是分层式方案的核心仪表。等距视角能告诉你"平面上在哪"，唯独告诉不了
    你"竖直方向差几层"——透视的深浅差别人眼分辨不出来。竖条把 Y 轴单独
    抽出来画成一根尺子，第三维就从"要猜"变成"能读"。
    """
    a = world.arena
    if a.yh <= 1:
        return                      # 单层关卡不需要这根尺子
    rows = a.yh
    cell = max(9, min(22, int((H - 300) / max(1, rows))))
    hgt = rows * cell
    x0 = 26
    y0 = int(H * 0.5 - hgt * 0.5)
    panel(surf, (x0 - 10, y0 - 26, 74, hgt + 46), 165)
    text(surf, "层" if not world.en else "LYR", (x0 - 2, y0 - 24), 15, C_DIM)

    def row_y(y):
        return y0 + (a.y_hi - y) * cell

    # 果实 / 符文 在各层的分布
    marks = {}
    for f in world.foods:
        marks.setdefault(int(f.cell[1]), []).append(
            GOLD_COL if f.kind == "gold" else FOOD_COL)
    for r in world.runes:
        marks.setdefault(int(r.cell[1]), []).append(RUNES[r.key][2])

    cur = world.layer
    for y in range(a.y_lo, a.y_hi + 1):
        ry = row_y(y)
        on = (y == cur)
        bg = (46, 62, 96) if on else (24, 30, 48)
        pygame.draw.rect(surf, bg, (x0, ry + 1, 52, cell - 2))
        if on:
            pygame.draw.rect(surf, C_ACC2, (x0, ry + 1, 52, cell - 2), 2)
        if on and world.layer_flash() > 0:
            k = world.layer_flash() / 0.55
            pygame.draw.rect(surf, (int(90 + 140 * k), int(180 + 60 * k), 255),
                             (x0 - 2, ry - 1, 56, cell), 2)
        cols = marks.get(y, [])[:5]
        for i2, col in enumerate(cols):
            pygame.draw.circle(surf, col, (x0 + 10 + i2 * 9, ry + cell // 2),
                               max(2, cell // 6))
    # 蛇头所在层的箭头
    ry = row_y(cur)
    pygame.draw.polygon(surf, C_ACC2, [(x0 - 8, ry + cell // 2),
                                       (x0 - 2, ry + 2),
                                       (x0 - 2, ry + cell - 2)])
    text(surf, "%d/%d" % (cur - a.y_lo + 1, a.yh), (x0 + 2, y0 + hgt + 4), 16, C_TEXT)


def _minimap(surf, world, W, H):
    """右下角：**当前层的俯视图**。

    v1 用的是 XY/XZ/ZY 三张正交图——那是给"机体坐标飞行"配的世界坐标仪表，
    两套坐标系对不上，飞行中根本没法用。现在相机固定，俯视小地图和主画面
    朝向一致，扫一眼就能对上号。上下相邻层用暗色叠一层做参考。
    """
    n = world.n
    size = 132
    x0 = W - size - 18
    y0 = H - size - 18
    s = pygame.Surface((size, size), pygame.SRCALPHA)
    s.fill((14, 18, 32, 195))
    sc = size / float(n)
    # 直接用主相机的屏幕基向量投影，小地图就永远和主画面同向——
    # 自己再推一遍旋转公式只会多一个可能反掉的符号。
    fwd, rgt = world.screen_dirs()
    mid = (n - 1) * 0.5

    def put(c, col, big=False):
        dx, dz = c[0] - mid, c[2] - mid
        u = dx * rgt[0] + dz * rgt[2]
        v = dx * fwd[0] + dz * fwd[2]
        w = max(2, int(sc * (1.0 if big else 0.82)))
        pygame.draw.rect(s, col, (int((mid + u) * sc), int((mid - v) * sc), w, w))

    cur = world.layer
    g = world.arena.grid
    for y, k in ((cur - 1, 0.32), (cur, 1.0)):
        if not world.arena.in_band(y):
            continue
        idx = np.argwhere(g[:, y, :] != 0)
        for p2 in idx[:400]:
            put((int(p2[0]), y, int(p2[1])),
                (int(70 * k) + 16, int(80 * k) + 18, int(105 * k) + 24))
    for f in world.foods:
        d = int(f.cell[1]) - cur
        if abs(d) > 3:
            continue
        col = GOLD_COL if f.kind == "gold" else FOOD_COL
        k = 1.0 if d == 0 else 0.42
        put(f.cell, (col[0] * k, col[1] * k, col[2] * k), big=(d == 0))
    for r in world.runes:
        if abs(int(r.cell[1]) - cur) > 3:
            continue
        put(r.cell, RUNES[r.key][2])
    if world.boss:
        for c in list(world.boss.solid_cells())[:200]:
            if abs(int(c[1]) - cur) <= 1:
                put(c, (150, 90, 120))
    for sn in world.snakes:
        if not sn.alive:
            continue
        col = sn.ca if sn.player else sn.cb
        for c in sn.cells:
            d = int(c[1]) - cur
            if abs(d) > 3:
                continue
            k = 1.0 if d == 0 else 0.4
            put(c, (col[0] * 0.75 * k, col[1] * 0.75 * k, col[2] * 0.75 * k))
        put(sn.cells[0], (255, 255, 255) if sn.player else (255, 190, 190), big=True)
    surf.blit(s, (x0, y0))
    pygame.draw.rect(surf, (60, 74, 108), (x0, y0, size, size), 1)
    text(surf, "俯视 · 第 %d 层" % (cur - world.arena.y_lo + 1) if not world.en
         else "TOP · layer %d" % (cur - world.arena.y_lo + 1),
         (x0 + 4, y0 + 2), 13, (120, 134, 162))
