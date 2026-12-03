import datetime
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRADER_DIR = os.path.join(ROOT, "trader")


def run_cmd(args):
    proc = subprocess.run(
        [sys.executable] + args,
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=30,
    )
    return proc.returncode, (proc.stdout or "").strip(), (proc.stderr or "").strip()


def read_json(name):
    path = os.path.join(TRADER_DIR, name)
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(name, data):
    os.makedirs(TRADER_DIR, exist_ok=True)
    path = os.path.join(TRADER_DIR, name)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)


def main():
    sym = (sys.argv[1] if len(sys.argv) > 1 else "TSLA").strip().upper()
    logs = []

    # 1. Run entry.py check <SYM> --setup orb --write
    rc, out, err = run_cmd(["trader-entry/entry.py", "check", sym, "--setup", "orb", "--write"])
    logs.append(f"[entry.py] rc={rc}\n{out or err}")

    entry = read_json("entry.json")

    # If waiting/expired (market open but hasn't broken OR high yet, or market closed),
    # construct a clean planned breakout entry at OR High so exit/timemachine/size still run!
    if entry and entry.get("status") != "triggered" and entry.get("opening_range"):
        or_high = entry["opening_range"]["high"]
        or_low = entry["opening_range"]["low"]
        planned_entry = dict(entry)
        planned_entry["planned_status"] = entry.get("status")
        planned_entry["price"] = round(float(or_high), 2)
        planned_entry["reason"] = f"Planned ORB buy trigger above 15m OR High (${or_high:.2f}); current status: {entry.get('status')}"
        write_json("entry.json", planned_entry)

    # 2. Run exit.py plan --stop or-mid --target 1R --write
    rc2, out2, err2 = run_cmd(["trader-exit/exit.py", "plan", "--stop", "or-mid", "--target", "1R", "--write"])
    logs.append(f"[exit.py] rc={rc2}\n{out2 or err2}")

    # Restore original entry status if it was waiting/expired
    if entry and entry.get("status") != "triggered":
        write_json("entry.json", entry)

    # 3. Run timemachine.py run --write (best-effort)
    rc3, out3, err3 = run_cmd(["trader-timemachine/timemachine.py", "run", "--write"])
    logs.append(f"[timemachine.py] rc={rc3}\n{out3 or err3}")

    # 4. Run size.py --write
    rc4, out4, err4 = run_cmd(["trader-budget/size.py", "--write"])
    logs.append(f"[size.py] rc={rc4}\n{out4 or err4}")

    # 5. Run risk check.py
    rc5, out5, err5 = run_cmd(["trader-risk/check.py"])
    logs.append(f"[check.py] rc={rc5}\n{out5 or err5}")

    # 6. Update alerts from plan
    rc6, out6, err6 = run_cmd(["trader-alerts/alerts.py", "add", "--from-plan"])
    logs.append(f"[alerts.py] rc={rc6}\n{out6 or err6}")

    result = {
        "ok": True,
        "symbol": sym,
        "ranAt": datetime.datetime.utcnow().isoformat() + "Z",
        "entry": read_json("entry.json"),
        "plan": read_json("plan.json"),
        "timemachine": read_json("timemachine.json"),
        "orders": read_json("orders.json"),
        "alerts": read_json("alerts.json"),
        "config": read_json("config.json"),
        "logs": "\n\n".join(logs),
    }
    print(json.dumps(result))


if __name__ == "__main__":
    main()

