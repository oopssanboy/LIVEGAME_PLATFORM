import argparse
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from websockets.sync.client import connect


STOP_REQUESTED = False


def log(message):
    print(f"[web-runtime] {message}", flush=True)


def handle_signal(signum, frame):
    global STOP_REQUESTED
    STOP_REQUESTED = True
    log(f"Received signal {signum}; shutting down.")


def free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def run_command(command, env, timeout=10):
    return subprocess.run(
        command,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        timeout=timeout,
        check=False,
    )


def start_child(command, env):
    return subprocess.Popen(
        command,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=sys.stdout,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )


def stop_child(proc, name, timeout=6):
    if not proc or proc.poll() is not None:
        return

    log(f"Stopping {name} (pid={proc.pid})")

    try:
        os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=timeout)
    except ProcessLookupError:
        pass
    except subprocess.TimeoutExpired:
        log(f"{name} did not stop; sending SIGKILL.")
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            pass


def make_game_url(url, fps, width, height):
    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query["fps"] = str(fps)
    query["layout"] = "portrait" if height >= width else "landscape"
    query["width"] = str(width)
    query["height"] = str(height)

    return urlunsplit((
        parts.scheme,
        parts.netloc,
        parts.path,
        urlencode(query),
        parts.fragment,
    ))


def start_pulseaudio(runtime_dir, session_key):
    runtime_dir.mkdir(parents=True, exist_ok=True)
    runtime_dir.chmod(0o700)

    sink_name = f"lg_{session_key}"

    audio_env = os.environ.copy()
    audio_env["PULSE_RUNTIME_PATH"] = str(runtime_dir)
    audio_env["PULSE_SERVER"] = f"unix:{runtime_dir}/native"
    audio_env["PULSE_SINK"] = sink_name

    pulse = start_child(
        [
            "pulseaudio",
            "--daemonize=no",
            "--exit-idle-time=-1",
            "--log-target=stderr",
            "--log-level=warning",
            "--use-pid-file=no",
        ],
        audio_env,
    )

    ready = False
    for _ in range(30):
        if pulse.poll() is not None:
            raise RuntimeError("PulseAudio exited before becoming ready.")

        result = run_command(["pactl", "info"], audio_env, timeout=2)
        if result.returncode == 0:
            ready = True
            break

        time.sleep(0.5)

    if not ready:
        raise RuntimeError("PulseAudio socket did not become ready.")

    result = run_command(
        [
            "pactl",
            "load-module",
            "module-null-sink",
            f"sink_name={sink_name}",
            f"sink_properties=device.description=LiveGame_{session_key}",
        ],
        audio_env,
        timeout=5,
    )

    if result.returncode != 0:
        raise RuntimeError(
            f"Cannot create PulseAudio sink: {result.stderr.strip()}"
        )

    module_id = result.stdout.strip()
    log(f"PulseAudio ready; sink={sink_name}, module={module_id}")

    return pulse, audio_env, sink_name, module_id


def get_cdp_target(port, launch_url, timeout=45):
    parts = urlsplit(launch_url)
    expected_prefix = f"{parts.scheme}://{parts.netloc}{parts.path}"

    endpoint = f"http://127.0.0.1:{port}/json/list"
    deadline = time.monotonic() + timeout

    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(endpoint, timeout=2) as response:
                targets = json.loads(response.read().decode("utf-8"))

            for target in targets:
                if (
                    target.get("type") == "page"
                    and target.get("url", "").startswith(expected_prefix)
                    and target.get("webSocketDebuggerUrl")
                ):
                    return target

        except Exception:
            pass

        time.sleep(0.5)

    raise RuntimeError("Chromium game page did not appear in CDP.")


def cdp_call(ws, message_id, method, params=None, timeout=8):
    payload = {
        "id": message_id,
        "method": method,
        "params": params or {},
    }
    ws.send(json.dumps(payload))

    deadline = time.monotonic() + timeout

    while time.monotonic() < deadline:
        response = json.loads(ws.recv(timeout=max(0.1, deadline - time.monotonic())))

        if response.get("id") != message_id:
            continue

        if "error" in response:
            raise RuntimeError(f"CDP {method} failed: {response['error']}")

        return response.get("result", {})

    raise TimeoutError(f"CDP call timed out: {method}")


def cdp_evaluate(ws, message_id, expression):
    result = cdp_call(
        ws,
        message_id,
        "Runtime.evaluate",
        {
            "expression": expression,
            "returnByValue": True,
            "awaitPromise": True,
        },
    )

    if "exceptionDetails" in result:
        raise RuntimeError(f"Game page evaluation failed: {result['exceptionDetails']}")

    return result.get("result", {}).get("value")


def wait_for_game_ui(ws, timeout=45):
    deadline = time.monotonic() + timeout
    message_id = 10

    expression = """
    (() => {
      const button = document.querySelector('#sound-toggle');
      if (!button) {
        return {
          ready: document.readyState,
          exists: false
        };
      }

      const rect = button.getBoundingClientRect();

      return {
        ready: document.readyState,
        exists: true,
        pressed: button.getAttribute('aria-pressed'),
        label: document.querySelector('#sound-toggle-label')?.textContent?.trim() || '',
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height
        }
      };
    })()
    """

    while time.monotonic() < deadline:
        state = cdp_evaluate(ws, message_id, expression)
        message_id += 1

        if (
            isinstance(state, dict)
            and state.get("ready") == "complete"
            and state.get("exists")
            and state.get("rect", {}).get("width", 0) > 0
            and state.get("rect", {}).get("height", 0) > 0
        ):
            return state

        time.sleep(0.5)

    raise RuntimeError("Game UI or sound-toggle button did not become ready.")


def click_game_sound_button(ws, state):
    if state.get("pressed") == "true":
        log("Game sound is already enabled.")
        return state

    rect = state["rect"]
    x = rect["x"] + rect["width"] / 2
    y = rect["y"] + rect["height"] / 2

    log("Game sound is disabled; sending a real CDP mouse click.")

    cdp_call(
        ws, 100, "Input.dispatchMouseEvent",
        {"type": "mouseMoved", "x": x, "y": y},
    )
    cdp_call(
        ws, 101, "Input.dispatchMouseEvent",
        {
            "type": "mousePressed",
            "x": x,
            "y": y,
            "button": "left",
            "buttons": 1,
            "clickCount": 1,
        },
    )
    cdp_call(
        ws, 102, "Input.dispatchMouseEvent",
        {
            "type": "mouseReleased",
            "x": x,
            "y": y,
            "button": "left",
            "buttons": 0,
            "clickCount": 1,
        },
    )

    deadline = time.monotonic() + 5

    while time.monotonic() < deadline:
        current = cdp_evaluate(
            ws,
            103,
            """
            (() => ({
              pressed: document.querySelector('#sound-toggle')?.getAttribute('aria-pressed'),
              label: document.querySelector('#sound-toggle-label')?.textContent?.trim() || ''
            }))()
            """,
        )

        if isinstance(current, dict) and current.get("pressed") == "true":
            log(f"Game sound enabled: {current.get('label', '')}")
            return current

        time.sleep(0.25)

    raise RuntimeError("Could not enable sound through the game's own control.")


def start_chromium(launch_url, audio_env, profile_dir, width, height):
    port = free_port()

    command = [
        "chromium",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
        "--autoplay-policy=no-user-gesture-required",
        "--ozone-platform=x11",
        "--remote-debugging-address=127.0.0.1",
        f"--remote-debugging-port={port}",
        "--remote-allow-origins=http://localhost",
        f"--user-data-dir={profile_dir}",
        f"--window-size={width},{height}",
        "--force-device-scale-factor=1",
        "--kiosk",
        launch_url,
    ]

    chrome = start_child(command, audio_env)
    log(f"Chromium started (pid={chrome.pid}, CDP port={port}).")

    return chrome, port


def start_ffmpeg(display, resolution, fps, sink_name, rtmp_url, audio_env):
    width, height = resolution

    command = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel", "warning",

        "-thread_queue_size", "512",
        "-f", "x11grab",
        "-draw_mouse", "0",
        "-framerate", str(fps),
        "-video_size", f"{width}x{height}",
        "-i", f"{display}.0+0,0",

        "-thread_queue_size", "512",
        "-f", "pulse",
        "-sample_rate", "44100",
        "-channels", "2",
        "-i", f"{sink_name}.monitor",

        "-map", "0:v:0",
        "-map", "1:a:0",

        "-c:v", "libx264",
        "-preset", "veryfast",
        "-tune", "zerolatency",
        "-pix_fmt", "yuv420p",
        "-r", str(fps),
        "-g", str(fps * 2),
        "-sc_threshold", "0",
        "-b:v", "1800k",
        "-maxrate", "2200k",
        "-bufsize", "3600k",

        "-c:a", "aac",
        "-b:a", "128k",
        "-ar", "44100",
        "-ac", "2",

        "-f", "flv",
        rtmp_url,
    ]

    ffmpeg = start_child(command, audio_env)
    log(f"FFmpeg started (pid={ffmpeg.pid}); RTMP publisher launched.")

    return ffmpeg


def parse_resolution(value):
    try:
        width_text, height_text = value.lower().split("x", 1)
        width, height = int(width_text), int(height_text)
    except (ValueError, AttributeError):
        raise argparse.ArgumentTypeError("Resolution must use WIDTHxHEIGHT.")

    if not (320 <= width <= 3840 and 320 <= height <= 3840):
        raise argparse.ArgumentTypeError("Resolution is outside the supported range.")

    return width, height


def run(args):
    global STOP_REQUESTED

    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    width, height = parse_resolution(args.resolution)

    if args.fps not in (24, 30, 40, 50, 60):
        raise ValueError("Unsupported FPS. Use 24, 30, 40, 50, or 60.")

    display = os.environ.get("DISPLAY")
    if not display:
        raise RuntimeError("DISPLAY is missing. Start this module through xvfb-run.")

    session_key = hashlib.sha256(
        args.session_uuid.encode("utf-8")
    ).hexdigest()[:12]

    runtime_dir = Path(tempfile.mkdtemp(prefix=f"livegame-{session_key}-"))
    runtime_dir.chmod(0o700)

    audio_dir = runtime_dir / "pulse"
    profile_dir = runtime_dir / "chromium"

    pulse = None
    chrome = None
    ffmpeg = None
    audio_env = None
    module_id = None

    try:
        pulse, audio_env, sink_name, module_id = start_pulseaudio(
            audio_dir, session_key
        )

        profile_dir.mkdir(parents=True, exist_ok=True)
        profile_dir.chmod(0o700)

        game_url = make_game_url(
            args.launch_url, args.fps, width, height
        )

        chrome, cdp_port = start_chromium(
            game_url,
            audio_env,
            profile_dir,
            width,
            height,
        )

        target = get_cdp_target(cdp_port, game_url)

        log("Game page detected; connecting to its original sound control.")

        with connect(
            target["webSocketDebuggerUrl"],
            origin="http://localhost",
            open_timeout=10,
            close_timeout=2,
            max_size=2**20,
        ) as ws:
            cdp_call(ws, 1, "Runtime.enable")
            cdp_call(ws, 2, "Page.enable")

            state = wait_for_game_ui(ws)
            log(
                f"Game ready; initial sound state={state.get('pressed')}, "
                f"label={state.get('label', '')}"
            )

            ffmpeg = start_ffmpeg(
                display,
                (width, height),
                args.fps,
                sink_name,
                args.rtmp_url,
                audio_env,
            )

            time.sleep(2)

            if ffmpeg.poll() is not None:
                raise RuntimeError(
                    f"FFmpeg exited during startup: {ffmpeg.returncode}"
                )

            click_game_sound_button(ws, state)

        log(
            f"WEB RUNTIME READY: session={args.session_uuid}, "
            f"resolution={width}x{height}, fps={args.fps}, audio=PulseAudio"
        )

        while not STOP_REQUESTED:
            for name, proc in (
                ("PulseAudio", pulse),
                ("Chromium", chrome),
                ("FFmpeg", ffmpeg),
            ):
                if proc.poll() is not None:
                    raise RuntimeError(
                        f"{name} exited unexpectedly with code {proc.returncode}."
                    )

            time.sleep(1)

        return 0

    finally:
        stop_child(ffmpeg, "FFmpeg")
        stop_child(chrome, "Chromium")

        if module_id and audio_env:
            run_command(
                ["pactl", "unload-module", module_id],
                audio_env,
                timeout=5,
            )

        stop_child(pulse, "PulseAudio")

        shutil.rmtree(runtime_dir, ignore_errors=True)
        log("Web runtime cleanup finished.")


def main():
    parser = argparse.ArgumentParser(description="LiveGame Web Runtime Supervisor")
    parser.add_argument("--session-uuid", required=True)
    parser.add_argument("--launch-url", required=True)
    parser.add_argument("--rtmp-url", required=True)
    parser.add_argument("--resolution", default="1080x1920")
    parser.add_argument("--fps", type=int, default=30)

    args = parser.parse_args()

    try:
        return run(args)
    except Exception as exc:
        log(f"FATAL: {type(exc).__name__}: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())