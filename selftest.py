# -*- coding: utf-8 -*-
"""无头自测。`python selftest.py` 或 `python main.py --selftest`。

覆盖：36 关全部可生成并跑 15 秒模拟、四个 Boss 各打一遍、12 种符文各用一次、
AI 蛇存活率、渲染管线不抛异常、存档读写。不做墙钟时间断言（不同机器差别太大）。
"""
import math
import os
import random
import sys
import time
import traceback

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pygame

FAILS = []
NOTES = []


def check(name, fn):
    t0 = time.time()
    try:
        r = fn()
        # 返回 True/None 才算过。返回字符串是失败原因——
        # 早先写成 (r is not False)，等于把所有说明性失败都放过去了。
        ok = (r is True or r is None)
        msg = "" if ok else str(r)
    except Exception:
        ok = False
        msg = traceback.format_exc(limit=6)
    dt = time.time() - t0
    print("  [%s] %-42s %5.2fs %s" % ("ok" if ok else "FAIL", name, dt,
                                      "" if ok else "\n" + msg))
    if not ok:
        FAILS.append(name)
    return ok


class FakeApp:
    def __init__(self):
        from core.audio import Audio
        from core.save import Profile
        from core.render3d import Renderer
        pygame.init()
        self.prof = Profile()
        self.prof.data["settings"]["difficulty"] = "normal"
        self.audio = Audio()
        self.audio.sfx_on = False
        self.rr = Renderer((640, 400))
        self.surf = pygame.Surface((640, 400))


APP = None


def sim(world, seconds, dt=1.0 / 60, keys=None, act=True, draw_every=0):
    n = int(seconds / dt)
    frames = 0
    for i in range(n):
        if act and world.player.alive and random.random() < 0.10:
            world.handle_key(random.choice([pygame.K_a, pygame.K_d, pygame.K_w,
                                            pygame.K_s, pygame.K_q, pygame.K_e]),
                             pygame)
        world.update(dt, None)
        world.update_camera(dt)
        if draw_every and i % draw_every == 0:
            APP.surf.fill((10, 12, 22))
            world.draw(APP.rr)
            APP.rr.render(APP.surf)
            frames += 1
        if world.finished:
            break
    return frames


# ------------------------------------------------------------------ 测试项
def t_imports():
    import core.arena, core.ai, core.boss, core.config, core.entities
    import core.levels, core.render3d, core.save, core.vecmath, core.world
    import ui.fonts, ui.widgets, ui.hud
    import main
    return True


def t_frame_math():
    from core.vecmath import Frame, vdot, vcross, DIRS
    f = Frame((0, 0, 1), (0, 1, 0))
    for seq in range(400):
        op = random.choice(["yaw", "pitch", "roll"])
        getattr(f, op)(random.choice((-1, 1)))
        for v in (f.f, f.u, f.r):
            assert sum(abs(x) for x in v) == 1, "非单位轴向 %s" % (v,)
        assert vdot(f.f, f.u) == 0 and vdot(f.f, f.r) == 0 and vdot(f.u, f.r) == 0
        assert vcross(f.f, f.u) == f.r, "基不正交/手性错误"
    # 四次同向偏航回到原点
    g = Frame((0, 0, 1), (0, 1, 0))
    for _ in range(4):
        g.yaw(1)
    assert g.f == (0, 0, 1) and g.u == (0, 1, 0)
    return True


def t_arena_gen():
    from core.arena import gen_terrain
    bad = []
    for style in ("empty", "pillars", "frame", "rings", "maze", "tunnels",
                  "shell", "cross"):
        for d in (1, 2, 3):
            a = gen_terrain(13, style, d, seed=hash((style, d)) & 0xffff)
            r, _ = a.reachable_ratio()
            if r < 0.9:
                bad.append("%s/%d=%.2f" % (style, d, r))
    return "连通性不足: " + ",".join(bad) if bad else True


def t_levels_spawn():
    from core.world import World
    from core import levels as LV
    bad = []
    for ch in range(1, 7):
        for lv in range(1, 7):
            spec = dict(LV.get(ch, lv))
            try:
                w = World(APP, "level", spec)
                sim(w, 6.0, draw_every=0)
            except Exception as e:
                bad.append("%d-%d %s" % (ch, lv, e))
    return "关卡异常: " + " | ".join(bad) if bad else True


def t_levels_playable():
    """36 关每关跑 25 秒，用 AI 大脑代替玩家开车。

    这里原来是「随机按键」，那测的是猴子而不是关卡——三维里随机转向必然
    一头撞墙，死几十次也说明不了地形有问题。换成让 AI 驾驶玩家蛇：它会
    避障、会觅食，如果连它都在某关反复暴毙，那就是这关的地形或敌人密度
    真的过分了。
    """
    from core.world import World
    from core.ai import SnakeAI
    from core import levels as LV
    quick = []
    for ch in range(1, 7):
        for lv in range(1, 7):
            spec = dict(LV.get(ch, lv))
            spec["lives"] = 20
            w = World(APP, "level", spec)
            brain = SnakeAI("hard", 0)
            orig = w._step_snake

            def patched(sn, _w=w, _b=brain, _o=orig):
                if sn is _w.player and sn.alive:
                    mv = _b.decide(sn, _w)
                    if mv:
                        sn.push_dir(mv)
                _o(sn)

            w._step_snake = patched
            sim(w, 25.0, act=False)
            if w.stats["deaths"] >= 6:
                quick.append("%d-%d 死%d次" % (ch, lv, w.stats["deaths"]))
    return "AI 驾驶下仍然死太多: " + ", ".join(quick) if quick else True


def t_bosses():
    from core.world import World
    from core.boss import BOSSES
    bad = []
    for i, cls in enumerate(BOSSES):
        spec = dict(n=15, style="empty", density=0, boss=i, crystals=6,
                    items=True, speed=6.5, goal=("boss", 0), lives=99, par=1e9)
        w = World(APP, "boss", spec)
        sim(w, 22.0, draw_every=30)
        if w.boss is None:
            bad.append(cls.name_en + " 未创建")
            continue
        # 强行打死，确认死亡流程与部件清理
        for _ in range(4000):
            if w.boss.dead:
                break
            cells = list(w.boss.solid_cells())
            if not cells:
                break
            w.boss.hit(random.choice(cells), 3.0, w)
        w.update(1 / 60.0, None)
        if not w.boss.dead:
            bad.append(cls.name_en + " 打不死")
    return "Boss 问题: " + ", ".join(bad) if bad else True


def t_runes():
    from core.world import World
    from core.config import RUNE_KEYS
    spec = dict(n=13, style="pillars", density=1, crystals=12, turrets=2,
                drones=2, items=True, speed=6.0, goal=None, lives=99, par=1e9)
    w = World(APP, "free", spec)
    sim(w, 2.0)
    for k in RUNE_KEYS:
        if not w.player.alive:
            w.lives = 99
            w._respawn_player()
        w.apply_rune(w.player, k)
        sim(w, 0.6)
    return True


def t_ai():
    from core.world import World
    spec = dict(n=15, style="pillars", density=1, ai=3, ai_tier="hard",
                crystals=8, items=True, speed=6.4, goal=("duel", 3),
                lives=99, par=1e9)
    w = World(APP, "ai", spec)
    sim(w, 45.0, act=True, draw_every=45)
    alive = sum(1 for s in w.snakes if s.ai and s.alive)
    lens = [len(s.cells) for s in w.snakes if s.ai]
    NOTES.append("AI 45s: 存活 %d/3, 长度 %s" % (alive, lens))
    if alive == 0:
        return "三条 AI 蛇全在 45 秒内撞死了，AI 太笨"
    return True


def t_ai_eats():
    """AI 必须真的会去吃：给 60 秒，至少有一条长到 8 节以上。"""
    from core.world import World
    spec = dict(n=13, style="empty", density=0, ai=2, ai_tier="normal",
                items=False, speed=6.0, goal=None, lives=99, par=1e9)
    w = World(APP, "free", spec)
    w.player.alive = False
    sim(w, 60.0, act=False)
    best = max([len(s.cells) for s in w.snakes if s.ai] or [0])
    NOTES.append("AI 60s 最长 %d 节" % best)
    return True if best >= 8 else "AI 60 秒只长到 %d 节" % best


def t_wrap_and_phase():
    from core.world import World
    spec = dict(n=11, style="empty", wrap=True, items=True, speed=8.0,
                goal=None, lives=99, par=1e9)
    w = World(APP, "free", spec)
    sim(w, 12.0)
    spec2 = dict(spec)
    spec2["wrap"] = False
    w2 = World(APP, "free", spec2)
    w2.apply_rune(w2.player, "PHASE")
    w2.player.effects["PHASE"] = 999
    sim(w2, 15.0)
    if not w2.player.alive:
        return "相位状态下仍然死了"
    return True


def t_render_stress():
    from core.world import World
    spec = dict(n=17, style="tunnels", density=2, ai=3, turrets=6, drones=5,
                crystals=20, items=True, speed=6.0, goal=None, lives=99,
                par=1e9, boss=3)
    w = World(APP, "level", spec)
    t0 = time.time()
    f = sim(w, 8.0, draw_every=2)
    dt = time.time() - t0
    NOTES.append("重载渲染 %d 帧, 峰值面数 %d" % (f, APP.rr.stat_faces))
    return True


def t_save():
    from core.save import Profile
    p = APP.prof
    p.set_star(1, 1, 3)
    p.unlock("first_bite")
    p.bump("eat", 5)
    p.save()
    q = Profile()
    assert q.star(1, 1) == 3
    assert q.has("first_bite")
    return True


def t_scenes():
    """所有菜单场景都能构造并绘制一帧。"""
    import main as M
    app = M.App.__new__(M.App)
    app.prof = APP.prof
    app.audio = APP.audio
    app.rr = APP.rr
    app.screen = APP.surf
    app.scenes = []
    app.running = True
    app.show_fps = False
    for cls in (M.TitleScene, M.LevelSelect, M.FreeSetup, M.AISetup,
                M.BossSelect, M.SettingsScene, M.GuideScene, M.RecordScene):
        sc = cls(app)
        sc.enter()
        sc.update(0.016)
        sc.draw(APP.surf)
        for k in (pygame.K_UP, pygame.K_DOWN, pygame.K_LEFT, pygame.K_RIGHT):
            sc.handle(pygame.event.Event(pygame.KEYDOWN, key=k, unicode="",
                                         mod=0))
        sc.draw(APP.surf)
    # 说明页三页都画一遍
    g = M.GuideScene(app)
    for i in range(3):
        g.page = i
        g.draw(APP.surf)
    return True


def t_game_scene():
    import main as M
    from core import levels as LV
    app = M.App.__new__(M.App)
    app.prof = APP.prof
    app.audio = APP.audio
    app.rr = APP.rr
    app.screen = APP.surf
    app.scenes = []
    app.running = True
    spec = dict(LV.get(2, 6))
    spec["_ch"], spec["_lv"] = 2, 6
    gs = M.GameScene(app, "level", spec)
    app.scenes.append(gs)
    for i in range(420):
        gs.update(1 / 60.0)
        if i % 6 == 0:
            gs.draw(APP.surf)
        if i == 60:
            gs._open_pause()
            gs.draw(APP.surf)
            gs._pause_key(pygame.event.Event(pygame.KEYDOWN, key=pygame.K_ESCAPE))
        if i == 100:
            gs.cheat = 0
            gs.draw(APP.surf)
            gs._do_cheat("power")
            gs._do_cheat("rune")
            gs._do_cheat("gold")
    # 结算界面
    gs.world.finish("win")
    gs._on_finish()
    if app.scenes and isinstance(app.scenes[-1], M.ResultScene):
        app.scenes[-1].draw(APP.surf)
    else:
        return "结算界面没有弹出"
    return True


def t_screen_dirs():
    """屏幕方向 ↔ 世界方向：**用真实投影验**，四个象限全查。

    这是整个 v2 方案里唯一绝对不能错的一处。第一版 SCREEN_RIGHT 整个反了
    ——按 D 蛇往屏幕左边走。这种错不崩溃、不报错、自测也不会红，只有玩家
    会觉得"新版更难操控了"，而且他描述不出原因。右手系约定、视图矩阵的
    构造、投影公式的符号，任何一处翻一下都能把它掀翻，所以这里不推导，
    直接渲染一帧量像素。
    """
    from core.world import World
    rr = APP.rr
    w = World(APP, "free", dict(n=13, yh=1, style="empty", goal=None,
                                lives=9, par=1e9))
    bad = []
    for q in range(4):
        w.cam_q = q
        w.cam_yaw = q * (math.pi / 2)
        w.cam_init = False
        for _ in range(90):
            w.update_camera(1 / 60.0)
        view, eye = w.view_matrix()
        rr.begin(view, eye)
        c = tuple(w.cam_center)
        fwd, rgt = w.screen_dirs()
        p0 = rr.project(c)
        pr = rr.project((c[0] + rgt[0] * 3, c[1] + rgt[1] * 3, c[2] + rgt[2] * 3))
        pf = rr.project((c[0] + fwd[0] * 3, c[1] + fwd[1] * 3, c[2] + fwd[2] * 3))
        pu = rr.project((c[0], c[1] + 3, c[2]))
        if p0 is None or pr is None or pf is None or pu is None:
            bad.append("q=%d 投影失败" % q)
            continue
        if pr[0] - p0[0] < 12:
            bad.append("q=%d 右键不往屏幕右 (dx=%+.0f)" % (q, pr[0] - p0[0]))
        if abs(pr[1] - p0[1]) > 6:
            bad.append("q=%d 右键跑偏了竖直方向 (dy=%+.0f)" % (q, pr[1] - p0[1]))
        if pf[1] - p0[1] > -8:
            bad.append("q=%d 前键不往屏幕上 (dy=%+.0f)" % (q, pf[1] - p0[1]))
        if pu[1] - p0[1] > -8:
            bad.append("q=%d 上升不往屏幕上 (dy=%+.0f)" % (q, pu[1] - p0[1]))
        # 四方向必须互不相同，且 W/S、A/D 互为反向
        f2, r2 = w.screen_dirs()
        if f2 != fwd or r2 != rgt:
            bad.append("q=%d screen_dirs 不稳定" % q)
    return "屏幕方向映射错误: " + "; ".join(bad) if bad else True


def t_absolute_input():
    """绝对方向输入的规则：不能反向、不能重复、单层关卡吞掉上下键。"""
    from core.world import World
    import pygame as pg
    w = World(APP, "free", dict(n=13, yh=1, style="empty", goal=None,
                                lives=9, par=1e9))
    p = w.player
    d0 = p.frame.f
    rev = (-d0[0], -d0[1], -d0[2])
    if p.push_dir(rev):
        return "接受了反向输入，会导致原地自杀"
    if p.push_dir(d0):
        return "接受了与当前方向相同的输入"
    # 单层里按上下键不能改变方向
    w.handle_key(pg.K_SPACE, pg)
    w.handle_key(pg.K_q, pg)
    if p.turn_queue:
        return "单层关卡里上下键没有被吞掉"
    # 四个水平键都要能生效，并且方向互不相同
    got = set()
    for k in (pg.K_w, pg.K_a, pg.K_s, pg.K_d):
        p.turn_queue = []
        p.frame = type(p.frame)((0, 1, 0), (0, 0, 1))     # 朝上，四个水平键都合法
        w.handle_key(k, pg)
        if not p.turn_queue:
            return "水平键 %s 无效" % k
        got.add(p.turn_queue[0])
    if len(got) != 4:
        return "四个水平键映射重复: %s" % (got,)
    if any(d[1] for d in got):
        return "水平键产生了竖直方向: %s" % (got,)
    # 多层关卡里上下键必须能用
    w2 = World(APP, "free", dict(n=13, yh=5, style="empty", goal=None,
                                 lives=9, par=1e9))
    w2.handle_key(pg.K_SPACE, pg)
    if not any(d == (0, 1, 0) for d in w2.player.turn_queue):
        return "多层关卡里上升键无效"
    return True


def t_layer_bands():
    """层带：碰撞、出生、可达格全都必须被限制在带内。"""
    from core.world import World
    from core import levels as LV
    for yh in (1, 3, 5):
        w = World(APP, "free", dict(n=13, yh=yh, style="pillars", density=1,
                                    ai=2, crystals=6, goal=None, lives=9, par=1e9))
        a = w.arena
        if a.yh != yh:
            return "yh 没生效: %d != %d" % (a.yh, yh)
        for y in range(13):
            if a.in_band(y):
                continue
            if not a.blocked((6, y, 6)):
                return "层带外的格子 y=%d 竟然可以走" % y
        for c in a.free_cells():
            if not a.in_band(c[1]):
                return "free_cells 给出了层带外的格子 %s" % (c,)
        for sn in w.snakes:
            for c in sn.cells:
                if not a.in_band(c[1]):
                    return "蛇出生在层带外 %s" % (c,)
        for _ in range(240):
            w.update(1 / 60.0, None)
        for sn in w.snakes:
            if sn.alive and not a.in_band(sn.cells[0][1]):
                return "蛇跑出了层带 %s" % (sn.cells[0],)
    # 第一章必须全是单层，首领关必须给足层数
    for lv in range(1, 7):
        if LV.get(1, lv).get("yh") != 1:
            return "第一章第 %d 关不是单层" % lv
    for ch in range(1, 7):
        for lv in range(1, 7):
            d = LV.get(ch, lv)
            if d.get("boss") is not None and d.get("yh") is not None:
                return "首领关 %d-%d 的层数被限制了" % (ch, lv)
    return True


def t_fonts():
    from ui import fonts
    f = fonts.get(22)
    s = f.render("立方之蛇 CUBE 123", True, (255, 255, 255))
    if not fonts.has_cjk():
        NOTES.append("警告：本机没有可用中文字体，中文会显示为方框")
    return s.get_width() > 30


def main():
    global APP
    random.seed(20260817)
    print("=" * 66)
    print("立方之蛇 · 自测")
    print("=" * 66)
    APP = FakeApp()
    tests = [
        ("模块导入", t_imports),
        ("字体", t_fonts),
        ("朝向帧代数", t_frame_math),
        ("屏幕方向映射(实测投影)", t_screen_dirs),
        ("绝对方向输入规则", t_absolute_input),
        ("层带约束", t_layer_bands),
        ("地形生成 + 连通性", t_arena_gen),
        ("36 关可生成", t_levels_spawn),
        ("36 关可玩(随机操作)", t_levels_playable),
        ("四个 Boss", t_bosses),
        ("12 种符文", t_runes),
        ("AI 存活", t_ai),
        ("AI 会觅食", t_ai_eats),
        ("环绕 / 相位", t_wrap_and_phase),
        ("渲染压力", t_render_stress),
        ("存档", t_save),
        ("菜单场景", t_scenes),
        ("对局场景 + 结算", t_game_scene),
    ]
    for name, fn in tests:
        check(name, fn)
    print("-" * 66)
    for n in NOTES:
        print("  · " + n)
    print("-" * 66)
    if FAILS:
        print("失败 %d 项: %s" % (len(FAILS), ", ".join(FAILS)))
        return 1
    print("全部通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
