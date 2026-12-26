"""Drives the official Colab CLI from one process: get a machine, upload, run, download.

Starting Python costs 2 s on an idle computer and over a minute on a busy one, so every step shares this process.
Usage: local.py '{"gpu": "L4", "auto": true, "boot": "boot.py"}'; the job arrives on stdin as one JSON line.
"""
import contextlib
import io
import json
import os
import re
import sys
import tempfile
import threading
import time

os.environ.setdefault("REQUEST_TIMEOUT", "60")  # the CLI gives a slow connection 10 s, and then takes it for a lost one
from colab_cli.cli import app

ORDER = ("G4", "A100", "L4", "T4")  # best first
REFUSED_MIN = 30  # a GPU Google had none of is not asked for again for this long
TMP = tempfile.gettempdir()
LOCK = os.path.join(TMP, "telstar.lock")


class Tee(io.StringIO):
    def __init__(self, out):
        super().__init__()
        self.out = out

    def write(self, text):
        if self.out:
            self.out.write(text)
            self.out.flush()
        return super().write(text)


def colab(*args, show=False):
    """Run one CLI command here; returns (ok, everything it printed)."""
    said = Tee(sys.stderr if show else None)
    stdin, sys.stdin = sys.stdin, io.StringIO()  # without a session the CLI asks for a code: it must not read our job
    with contextlib.redirect_stdout(said), contextlib.redirect_stderr(said):
        try:
            code = app(list(args), standalone_mode=False)
        except SystemExit as e:
            code = e.code
        except EOFError:
            code = 1
        except Exception as e:  # the CLI lets network errors through
            print(f"{type(e).__name__}: {e}")
            code = 1
        finally:
            sys.stdin = stdin
    return not code, said.getvalue()


def leave(code):
    """After a lost connection the CLI leaves a thread listening, and a normal exit would wait for it forever."""
    sys.stdout.flush()
    sys.stderr.flush()
    with contextlib.suppress(OSError):
        os.remove(os.path.join(TMP, f"telstar-job-{os.getpid()}"))
    os._exit(code)


def fail(text):
    if re.search(r"authorization code", text, re.I):
        text = "NOT_SIGNED_IN"
    print(json.dumps({"error": text.strip()[-1500:]}), flush=True)
    leave(1)


@contextlib.contextmanager
def lock():
    """Two Claude sessions starting at once must not turn on two machines."""
    while True:
        try:
            os.close(os.open(LOCK, os.O_CREAT | os.O_EXCL))
            break
        except FileExistsError:
            with contextlib.suppress(OSError):
                if time.time() - os.path.getmtime(LOCK) > 180:
                    os.remove(LOCK)
            time.sleep(0.5)
    try:
        yield
    finally:
        with contextlib.suppress(OSError):
            os.remove(LOCK)


def plan(want, auto, running, refused):
    """Machines to try, in order. Reusing one that is already on beats asking for a better one: many accounts get one at a time."""
    if not auto:
        return [want]
    on = [g for g in ORDER if g in running]
    return on[:1] or [g for g in ORDER[ORDER.index(want):] if g not in refused or g == "T4"]


def better(running, refused):
    """Cards worth trading the machine that is on for."""
    on = [g for g in ORDER if g in running]
    return [g for g in ORDER[:ORDER.index(on[0])] if g not in refused] if on else []


def here():
    """Leave a sign of life while this job lasts, so that no other session turns its machine off."""
    mark = os.path.join(TMP, f"telstar-job-{os.getpid()}")
    while True:
        open(mark, "w").close()
        time.sleep(15)


def alone():
    for f in os.listdir(TMP):
        if f.startswith("telstar-job-") and f != f"telstar-job-{os.getpid()}":
            with contextlib.suppress(OSError):  # it finished meanwhile
                if time.time() - os.path.getmtime(os.path.join(TMP, f)) < 60:
                    return False
    return True


def no(gpu):
    return os.path.join(TMP, f"telstar-no-{gpu.lower()}")


def machine(want, auto, boot, swap=False):
    with lock():
        ok, listed = colab("sessions")
        if not ok:
            fail(listed)
        running = {g.upper() for g in re.findall(r"\[telstar-(\w+)\]", listed)}
        refused = {g for g in ORDER if os.path.exists(no(g)) and time.time() - os.path.getmtime(no(g)) < REFUSED_MIN * 60}
        if swap and better(running, refused) and alone():
            # Many accounts get one machine at a time: the lesser one has to go before asking
            for gpu in running:
                print(f"Trading the idle {gpu} for a better card...", file=sys.stderr, flush=True)
                colab("stop", "-s", f"telstar-{gpu.lower()}")
            running = set()
        text = ""
        options = plan(want, auto, running, refused)
        for gpu in options:
            name = f"telstar-{gpu.lower()}"
            if gpu in running:
                return name
            # The high-memory T4 has 8 cores instead of 2; accounts without it get the standard one
            for extra in (["--high-mem"], []) if gpu == "T4" else ([],):
                print(f"Asking Colab for a {gpu}...", file=sys.stderr, flush=True)
                # The CLI insists for over 3 minutes when Google has none free: do that only when nothing else is left
                os.environ["COLAB_CLI_ASSIGN_RETRIES"] = "3" if gpu == options[-1] and not extra else "0"
                ok, text = colab("new", "-s", name, "--gpu", gpu, *extra)
                if ok:
                    # Before anything else, so the machine turns itself off even if this computer dies now
                    ok, text = colab("exec", "-s", name, "--timeout", "0", "-f", boot)
                    if not ok:
                        colab("stop", "-s", name)
                        fail(text)
                    return name
            if not running:  # with another machine on, the refusal may only mean "one at a time"
                open(no(gpu), "w").close()
        fail(text)


def main():
    cfg = json.loads(sys.argv[1])
    if cfg.get("do") == "stop":
        for gpu in cfg["gpus"]:
            ok, _ = colab("stop", "-s", f"telstar-{gpu.lower()}")
            if ok:
                print(f"{gpu} stopped")
        return
    if cfg.get("do") == "status":
        for what in ("sessions", "usage"):
            ok, text = colab(what)
            if not ok:
                fail(text)
            print(text.strip())
        return

    t = time.time()
    threading.Thread(target=here, daemon=True).start()
    name = machine(cfg["gpu"], cfg["auto"], cfg["boot"], cfg.get("swap"))
    ready = time.time() - t
    line = sys.stdin.readline()
    if not line:
        sys.exit(1)  # packing failed on the other side, which already said why
    job = json.loads(line)
    if job["package"]:
        ok, text = colab("upload", "-s", name, job["package"], f"/content/{job['id']}.tgz")
        if not ok:  # a reused machine can turn itself off in between
            name = machine(cfg["gpu"], cfg["auto"], cfg["boot"])
            ok, text = colab("upload", "-s", name, job["package"], f"/content/{job['id']}.tgz")
        if not ok:
            fail(text)
    up = time.time() - t - ready
    for wait in (2, 5, 15, 0):
        ok, text = colab("exec", "-s", name, "--timeout", "0", "-f", job["script"], show=True)
        # The job goes on there without us: asking again waits for it and gets the same result, it does not repeat it
        if ok or not wait or "Connection was lost" not in text:
            break
        print("The connection dropped: picking the job up again...", file=sys.stderr, flush=True)
        time.sleep(wait)
    done = re.search(r"TELSTAR (\d+) ([0-9a-f]{64})", text)
    if not ok or (job["result"] and not done):
        fail("The job failed on the machine:\n" + text)
    ran = time.time() - t - ready - up
    if job["result"]:
        ok, text = colab("download", "-s", name, f"/content/{job['id']}.out", job["result"])
        if not ok:
            fail(text)
        colab("rm", "-s", name, f"/content/{job['id']}.out")
    down = time.time() - t - ready - up - ran
    print(json.dumps({"machine": name, "sha256": done and done[2], "seconds": [round(x, 1) for x in (ready, up, ran, down)]}))


if __name__ == "__main__":
    main()
    leave(0)
