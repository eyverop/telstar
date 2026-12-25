# Runs inside the Colab machine. boot() is sent once, right after the machine turns on; job() once per job.
import base64, hashlib, json, os, re, shutil, subprocess, sys, threading, time

IDLE_MIN = 4      # minutes without work before the machine turns itself off
PENDING_MIN = 20  # the same, while a result is still waiting to be downloaded


def _sh(command, **k):
    return subprocess.run(["bash", "-c", command], **k)


def _once(flag, work):
    if not os.path.exists(flag):
        work()
        open(flag, "w").close()


def _graphics():
    # Colab ships NVIDIA's drivers without registering them: Chrome would silently draw on the processor
    os.makedirs("/usr/share/glvnd/egl_vendor.d", exist_ok=True)
    with open("/usr/share/glvnd/egl_vendor.d/10_nvidia.json", "w") as f:
        json.dump({"file_format_version": "1.0.0", "ICD": {"library_path": "libEGL_nvidia.so.0"}}, f)
    with open("/etc/ld.so.conf.d/nvidia-colab.conf", "w") as f:
        f.write("/usr/lib64-nvidia\n")
    _sh("ldconfig")


def _chrome():
    _sh(
        "set -e; command -v google-chrome && exit; cd /tmp;"
        "curl -fsSLO https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb;"
        "apt-get install -y -qq ./google-chrome-stable_current_amd64.deb >/dev/null 2>&1 ||"
        " (apt-get update -qq && apt-get install -y -qq ./google-chrome-stable_current_amd64.deb >/dev/null)",
        check=True,
    )


def _blender():
    # Ubuntu's package has no denoiser and fails with Cycles' normal settings: use the official build
    _sh(
        "set -eo pipefail; b=https://download.blender.org/release/Blender4.5;"
        r"f=$(curl -fsSL $b/ | grep -oE 'blender-4\.5\.[0-9]+-linux-x64\.tar\.xz' | sort -uV | tail -1);"
        "mkdir -p /opt/blender; curl -fsSL $b/$f | tar -xJ -C /opt/blender --strip-components=1;"
        "apt-get install -y -qq libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libgl1 >/dev/null;"
        "ln -sf /opt/blender/blender /usr/local/bin/blender",
        check=True,
    )


def _needs(tools):
    with _telstar["tools"]:  # the boot and the first job may ask for the same one at once
        _once("/content/.telstar-graphics", _graphics)
        for tool in tools:
            _once(f"/content/.telstar-{tool}", {"chrome": _chrome, "blender": _blender}[tool])


def _watch():
    from google.colab import runtime

    while True:
        time.sleep(15)
        pending = any(f.endswith(".out") for f in os.listdir("/content"))
        if not _telstar["active"] and time.time() - _telstar["last"] > (PENDING_MIN if pending else IDLE_MIN) * 60:
            runtime.unassign()
            return


def _boot(tools):
    if "_telstar" in globals():
        return
    globals()["_telstar"] = {"active": 0, "last": time.time(), "tools": threading.Lock()}
    threading.Thread(target=_watch, daemon=True).start()
    if tools:  # installs while the files are still uploading; a failure shows up again in the job
        threading.Thread(target=_needs, args=(tools,), daemon=True).start()


def _end(d, text):
    with open(d + ".end", "w") as f:
        f.write(text)


def _job(p):
    _boot([])
    _telstar["active"] += 1
    d = f"/content/{p['id']}"
    try:
        if os.path.exists(d + ".end"):  # the connection dropped and this is the second call: tell how the first one ended
            with open(d + ".end") as f:
                said = f.read()
            print(said) if said.startswith("TELSTAR") or not said else sys.exit(said)
            return
        os.makedirs(d)
        if p["package"]:
            subprocess.run(["tar", "-xzf", d + ".tgz", "-C", d], check=True)
            os.remove(d + ".tgz")
        _needs(p["tools"])
        t = time.time()
        r = subprocess.Popen(["bash", "-c", p["command"]], cwd=d, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace", env={
            **os.environ,
            "CHROME_ARGS": "--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist --enable-gpu-rasterization",
        })
        for line in r.stdout:
            print(line, end="", flush=True)
        if r.wait():
            _end(d, f"The command ended with code {r.returncode}")
            sys.exit(f"The command ended with code {r.returncode}")
        print(f"{time.time() - t:.1f} s on the GPU machine")
        if p["get"]:
            out = os.path.join(d, p["get"])
            if not os.path.isfile(out):
                sys.exit(f"The command finished but did not write {p['get']}")
            with open(out, "rb") as f:
                digest = hashlib.file_digest(f, "sha256").hexdigest()
            os.replace(out, d + ".out")
            _end(d, f"TELSTAR {os.path.getsize(d + '.out')} {digest}")
            print("TELSTAR", os.path.getsize(d + ".out"), digest)
        else:
            _end(d, "")
    finally:
        shutil.rmtree(d, ignore_errors=True)
        _telstar["active"] -= 1
        _telstar["last"] = time.time()
