"""Generate Shelfscan's static MuJoCo replays from the twin and scan fixtures."""

import json
import os
from pathlib import Path
from xml.etree.ElementTree import Element, SubElement, tostring

os.environ.setdefault("MUJOCO_GL", "egl")

import mujoco as mj
import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
OUTPUT = PUBLIC / "mujoco"
TITLES = ("Path clearance", "Shelf reach", "Item and gap identified", "Place item")
STATES = {"ok": "Stocked", "gap": "Shelf gap", "misplaced": "Misplaced"}
START = (-2.8, -4.6)
SHELF_FACE = .475
PARCEL_HALF = .09
GEOM = mj.mjtObj.mjOBJ_GEOM


def element(parent, tag, **attrs):
    def value(item):
        if isinstance(item, (tuple, list)):
            return " ".join(map(str, item))
        return str(item)

    return SubElement(parent, tag, {key: value(item) for key, item in attrs.items()})


def box(parent, name, pos, size, rgba, layer=0, mask=0, **attrs):
    return element(parent, "geom", name=name, type="box", pos=pos, size=size, rgba=rgba,
                   contype=layer, conaffinity=mask, **attrs)


def build_model(bays, observations, spec):
    model = Element("mujoco", model="Shelfscan / Market 07")
    element(model, "option", timestep=.005, integrator="implicitfast")
    element(element(model, "visual"), "headlight", ambient=(.35, .35, .35), diffuse=(.6, .6, .6))
    world = element(model, "worldbody")
    element(world, "light", pos=(1, -3, 9), dir=(-.2, .3, -1), diffuse=(.9, .9, .9))
    element(world, "light", pos=(4, 6, 6), dir=(-.3, -.5, -1), diffuse=(.45, .45, .45))
    box(world, "floor", (0, 0, -.06), (6, 5.5, .06), (.21, .29, .34, 1), 4, 8)
    for bay in bays:
        name, x, y, height = bay["id"], bay["x"], bay["z"], bay["height"]
        box(world, f"{name}-back", (x - .42, y, 1.05), (.06, .965, 1.05), (.27, .34, .40, 1), 4, 8)
        box(world, f"{name}-drive-collider", (x, y, .16), (SHELF_FACE, .96, .16), (0, 0, 0, 0), 2, 1)
        for offset in (-.93, .93):
            for post in (-.45, .43):
                box(world, f"{name}-post-{offset}-{post}", (x + post, y + offset, 1.07),
                    (.035, .035, 1.07), (.40, .51, .58, 1), 4, 8)
        deck = height - PARCEL_HALF
        for index, level in enumerate([.23, .77, 1.31, 1.86]):
            if abs(level - deck) > .26:
                box(world, f"{name}-deck-{index}", (x, y, level - .04),
                    (SHELF_FACE, .96, .04), (.35, .48, .54, 1), 4, 8)
        box(world, f"{name}-target-deck", (x, y, deck - .04), (SHELF_FACE, .96, .04),
            (.50, .64, .69, 1), 4, 8)
        for offset in (-.63, -.32, .32, .63):
            box(world, f"{name}-product-{offset}", (x + .19, y + offset, height),
                (.11, .11, PARCEL_HALF), (.23, .54, .47, 1), 4, 8)
        state = observations[name]["state"]
        if state != "gap":
            color = (.76, .31, .32, 1) if state == "misplaced" else (.23, .54, .47, 1)
            box(world, f"{name}-occupied-slot", (x + .24, y, height),
                (PARCEL_HALF,) * 3, color, 4, 8)
        # A low curb models the clearance from the shelf face to the aisle's opposite edge.
        box(world, f"{name}-aisle-edge", (x + SHELF_FACE + bay["aisleWidth"] + .04, y, .12),
            (.04, 1.05, .12), (.62, .48, .29, 1), 2, 1)

    robot = element(world, "body", name="robot", pos=(*START, 0))
    element(robot, "joint", name="drive-x", type="slide", axis=(1, 0, 0), damping=30)
    element(robot, "joint", name="drive-y", type="slide", axis=(0, 1, 0), damping=30)
    color = (.24, .74, .63, 1) if spec["width"] < .8 else (.80, .47, .22, 1)
    box(robot, "chassis", (0, 0, .17), (spec["width"] / 2, .25, .15), color, 1, 2, mass=24)
    box(robot, "mast", (.10, 0, spec["reach"] / 2), (.05, .06, spec["reach"] / 2),
        (.20, .31, .36, 1), mass=4)
    lift = element(robot, "body", pos=(0, 0, .33))
    element(lift, "joint", name="lift", type="slide", axis=(0, 0, 1), damping=17,
            range=(0, spec["reach"] - .33))
    box(lift, "lift-carriage", (0, 0, .03), (.14, .10, .06), color, mass=2)
    gripper = element(lift, "body", name="gripper", pos=(-.18, 0, 0))
    element(gripper, "joint", name="extend", type="slide", axis=(-1, 0, 0), damping=12, range=(0, 1.1))
    for offset in (-.13, .13):
        box(gripper, f"finger-{offset}", (0, offset, 0), (.11, .025, .04), color, mass=.2)
    element(gripper, "site", name="grip", size=.018, rgba=(1, .7, .25, 1))

    parcel = element(world, "body", name="parcel", pos=(5.7, -5.2, PARCEL_HALF))
    element(parcel, "freejoint", name="parcel-free")
    box(parcel, "parcel-box", (0, 0, 0), (PARCEL_HALF,) * 3, (.95, .69, .25, 1), 8, 4, mass=.15)
    equality = element(model, "equality")
    element(equality, "weld", name="grasp", body1="gripper", body2="parcel",
            relpose=(0, 0, 0, 1, 0, 0, 0), active="false")
    motors = element(model, "actuator")
    for joint, kp, kv, force in (("drive-x", 610, 230, 280), ("drive-y", 610, 230, 280),
                                 ("lift", 1600, 60, 260), ("extend", 900, 25, 120)):
        element(motors, "position", joint=joint, kp=kp, kv=kv, forcerange=(-force, force))
    return mj.MjModel.from_xml_string(tostring(model, encoding="unicode"))


def run(bays, observations, bay, robot, spec, frame):
    model = build_model(bays, observations, spec)
    data = mj.MjData(model)
    steps, route = [], []
    stem = f"{frame['id']}-{robot}"
    deck_id = model.geom(f"{bay['id']}-target-deck").id
    parcel_id = model.geom("parcel-box").id
    base_id = model.geom("chassis").id
    grip = data.site("grip")
    park_x = bay["x"] + SHELF_FACE + bay["aisleWidth"] / 2
    goal = np.array([bay["x"] + .24, bay["z"], bay["height"]])
    mj.mj_forward(model, data)

    def contacts(geom):
        return {c.geom2 if c.geom1 == geom else c.geom1 for c in data.contact if geom in (c.geom1, c.geom2)}

    def drive(x, y):
        target = np.array([x - START[0], y - START[1]])
        origin = data.qpos[:2].copy()
        duration = max(.25, np.linalg.norm(target - origin) / 1.5)
        for i in range(int((duration + 2.5) / model.opt.timestep)):
            data.ctrl[:2] = origin + (target - origin) * min(1, i * model.opt.timestep / duration)
            mj.mj_step(model, data)
            if i % 25 == 0:
                route.append({"x": round(float(data.qpos[0]) + START[0], 3),
                              "z": round(float(data.qpos[1]) + START[1], 3), "height": 0})
            if contacts(base_id):
                return False
            if (i * model.opt.timestep >= duration and np.linalg.norm(data.qpos[:2] - target) < .015
                    and np.linalg.norm(data.qvel[:2]) < .04):
                return True
        return False

    def settle(seconds):
        for _ in range(int(seconds / model.opt.timestep)):
            mj.mj_step(model, data)
        mj.mj_forward(model, data)

    def checkpoint(passed, detail, distance, lookat):
        index = len(steps)
        path = OUTPUT / f"{stem}-{index + 1}.jpg"
        camera = mj.MjvCamera()
        camera.lookat[:] = lookat
        camera.distance, camera.azimuth, camera.elevation = distance, 143, -27
        with mj.Renderer(model, height=216, width=384) as renderer:
            renderer.update_scene(data, camera=camera)
            Image.fromarray(renderer.render()).save(path, quality=81, optimize=True)
        steps.append({"title": TITLES[index], "result": "pass" if passed else "fail",
                      "detail": detail, "evidence": frame["id"], "simFrame": f"/mujoco/{path.name}"})
        return passed

    reached = drive(park_x, START[1]) and drive(park_x, bay["z"])
    route.append({"x": round(float(data.qpos[0]) + START[0], 3),
                  "z": round(float(data.qpos[1]) + START[1], 3), "height": 0})
    hit = sorted(contacts(base_id))
    obstacle = f"chassis contact with {model.geom(hit[0]).name}" if hit else "stopped short of the bay"
    if checkpoint(reached, f"{bay['aisleWidth']:.2f} m aisle / {spec['width']:.2f} m chassis · " +
                  ("arrived with no chassis contacts." if reached else f"{obstacle}."),
                  5.8, (route[-1]["x"] - .45, route[-1]["z"], .7)):
        data.ctrl[2] = min(bay["height"], spec["reach"]) - .33
        settle(1.1)
        actual = float(grip.xpos[2])
        if checkpoint(abs(actual - goal[2]) < .035,
                      f"Gripper reached {actual:.2f} m / {goal[2]:.2f} m target.",
                      3.4, (park_x - .4, bay["z"], goal[2] * .65)):
            hit_id = np.array([-1], dtype=np.int32)
            ray_start = goal + np.array([.31, 0, 0])
            distance = mj.mj_ray(model, data, ray_start, np.array([-1., 0., 0.]), None, 1, -1, hit_id)
            vacant = distance < 0 or distance > .36
            if checkpoint(vacant, f"{bay['product']} · {STATES[frame['state']]} · " +
                          ("simulated slot is clear." if vacant else "simulated slot is obstructed."),
                          3.0, (bay["x"] + .55, bay["z"], goal[2])):
                data.ctrl[2] += .07
                settle(.5)
                parcel_q = model.joint("parcel-free").qposadr[0]
                parcel_v = model.joint("parcel-free").dofadr[0]
                data.qpos[parcel_q:parcel_q + 3] = grip.xpos
                data.qpos[parcel_q + 3:parcel_q + 7] = (1, 0, 0, 0)
                data.qvel[parcel_v:parcel_v + 6] = 0
                data.eq_active[model.equality("grasp").id] = True
                mj.mj_forward(model, data)
                data.ctrl[3] = grip.xpos[0] - goal[0]
                settle(.9)
                data.eq_active[model.equality("grasp").id] = False
                data.ctrl[3] = 0
                settle(1.4)
                error = np.linalg.norm(data.geom("parcel-box").xpos - goal)
                stable = np.linalg.norm(data.qvel[parcel_v:parcel_v + 3]) < .03
                supported = deck_id in contacts(parcel_id)
                placed = bool(error < .075 and stable and supported)
                checkpoint(placed, f"Parcel settled {error * 100:.1f} cm from the target"
                           + (" on the shelf." if placed else "; placement was not stable in the slot."),
                           3.0, (bay["x"] + .55, bay["z"], goal[2]))

    for title in TITLES[len(steps):]:
        steps.append({"title": title, "result": "skipped", "detail": "Blocked by an earlier step.",
                      "evidence": frame["id"]})
    print(f"{stem}: {' / '.join(step['result'] for step in steps)}")
    return {"steps": steps, "route": route}


def main():
    bays = json.loads((ROOT / "src/store.json").read_text())["bays"]
    robots = json.loads((ROOT / "src/robots.json").read_text())
    OUTPUT.mkdir(exist_ok=True)
    rollouts = {}
    for night in ("previous", "current"):
        frames = [json.loads(line) for line in (PUBLIC / f"{night}.jsonl").read_text().splitlines() if line.strip()]
        observations = {frame["bay"]: frame for frame in frames}
        for bay in bays:
            frame = observations[bay["id"]]
            rollouts[frame["id"]] = {robot: run(bays, observations, bay, robot, spec, frame)
                                     for robot, spec in robots.items()}
    used_images = {Path(step["simFrame"]).name for run_set in rollouts.values() for run in run_set.values()
                   for step in run["steps"] if "simFrame" in step}
    for stale in OUTPUT.glob("*.jpg"):
        if stale.name not in used_images:
            stale.unlink()
    (ROOT / "src/mujoco-rollouts.json").write_text(json.dumps({
        "engine": f"MuJoCo {mj.__version__}", "rollouts": rollouts,
    }, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
