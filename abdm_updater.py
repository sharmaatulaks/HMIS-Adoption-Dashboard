"""
ABDM Dashboard CSV Auto-Updater
--------------------------------
1. Opens the ABDM Dashboard login page in a visible Chrome window.
2. Waits for you to log in manually (username, password, OTP & CAPTCHA).
3. Downloads the 3 CSV reports:
   - ABDM_Enabled_Facilities.csv
   - Scan and Share_details.csv
   - Health Records Linked_details.csv
   If abdm_workflow.py exists (created after the one-time training pass),
   it navigates to "Reporting solution", sets filters, and downloads all 3
   CSVs automatically. Otherwise it listens while you click Download once.
4. Validates each CSV is non-empty, replaces the files in data/ directly,
   shows an old-vs-new summary, and asks Y/N before pushing to GitHub Pages.
"""

from __future__ import annotations

import csv
import datetime as dt
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Callable

PORTAL_URL = "https://dashboard.abdm.gov.in/abdm/"
STATE_NAME = "The Dadra And Nagar Haveli And Daman And Diu"

REPO_DIR = Path(__file__).resolve().parent
DATA_DIR = REPO_DIR / "data"
WORKFLOW_PATH = REPO_DIR / "abdm_workflow.py"

TARGET_FILES = [
    "ABDM_Enabled_Facilities.csv",
    "Scan and Share_details.csv",
    "Health Records Linked_details.csv",
]


def format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def inspect_csv(path: Path) -> tuple[int, int, list[str]]:
    """Return (data_row_count, file_size_bytes, header_columns)."""
    if not path.is_file():
        return 0, 0, []
    size = path.stat().st_size
    if size == 0:
        return 0, 0, []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, [])
        row_count = sum(1 for row in reader if any(cell.strip() for cell in row))
    return row_count, size, [h.strip() for h in header]


def get_latest_date(path: Path) -> str:
    """Return the latest YYYY-MM-DD (or max string) in the CSV's Date column."""
    if not path.is_file():
        return "-"
    latest = ""
    try:
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            if not reader.fieldnames:
                return "-"
            date_col = next((c for c in reader.fieldnames if c and c.strip().lower() == "date"), None)
            if not date_col:
                return "-"
            for row in reader:
                val = (row.get(date_col) or "").strip()
                if val and val > latest:
                    latest = val
    except Exception:
        return "-"
    return latest or "-"


def classify_download(suggested_name: str, header: list[str]) -> str | None:
    """Identify which of the 3 target CSV files a download belongs to."""
    name_l = suggested_name.lower()
    header_set = {h.lower() for h in header}

    # Unique schema check for ABDM Enabled Facilities
    if "service id" in header_set or "solution type" in header_set or "display name" in header_set:
        return "ABDM_Enabled_Facilities.csv"

    # Filename checks
    if "enabled" in name_l or "facilit" in name_l:
        return "ABDM_Enabled_Facilities.csv"
    if "scan" in name_l or "share" in name_l:
        return "Scan and Share_details.csv"
    if "health" in name_l or "record" in name_l or "hrl" in name_l or "link" in name_l:
        return "Health Records Linked_details.csv"

    return None


def find_git() -> str | None:
    git_cmd = shutil.which("git")
    if git_cmd:
        return git_cmd
    for candidate in (
        r"C:\Program Files\Git\cmd\git.exe",
        r"C:\Program Files\Git\bin\git.exe",
        r"C:\Program Files (x86)\Git\cmd\git.exe",
    ):
        if Path(candidate).is_file():
            return candidate
    return None


def launch_browser(playwright):
    """Launch visible Chrome (fallback to Edge) with downloads enabled."""
    for channel in ("chrome", "msedge"):
        try:
            return playwright.chromium.launch(
                channel=channel,
                headless=False,
                args=["--start-maximized"],
            )
        except Exception:
            continue
    return playwright.chromium.launch(headless=False, args=["--start-maximized"])


def load_workflow() -> Callable | None:
    if not WORKFLOW_PATH.is_file():
        return None
    spec = importlib.util.spec_from_file_location("abdm_workflow", WORKFLOW_PATH)
    if not spec or not spec.loader:
        return None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    fn = getattr(mod, "download_reports", None)
    return fn if callable(fn) else None


def assisted_download_mode(page, temp_dir: Path) -> dict[str, Path]:
    """
    Fallback before one-time training: captures the 3 CSV downloads automatically
    as the user clicks Download in the open Chrome window.
    """
    captured: dict[str, Path] = {}

    print("\n" + "=" * 68)
    print("  ASSISTED MODE (no abdm_workflow.py trained yet)")
    print("  Open 'Reporting solution', apply your State & Date filters,")
    print("  and click Download for each of the 3 CSV reports:")
    for f in TARGET_FILES:
        print(f"    [ ] {f}")
    print("  Downloads are captured and matched automatically.")
    print("  Press Ctrl+C to cancel.")
    print("=" * 68 + "\n")

    def on_download(download):
        suggested = download.suggested_filename or "download.csv"
        tmp_path = temp_dir / f"{len(os.listdir(temp_dir))}_{suggested}"
        try:
            download.save_as(str(tmp_path))
        except Exception as exc:
            print(f"  [!] Failed saving download '{suggested}': {exc}")
            return

        rows, size, header = inspect_csv(tmp_path)
        target = classify_download(suggested, header)
        if not target:
            print(f"\n  Downloaded: {suggested} ({rows} rows, {format_size(size)})")
            print("  Could not auto-detect which report this is:")
            for i, name in enumerate(TARGET_FILES, 1):
                print(f"    {i}. {name}")
            print("    0. Ignore this file")
            choice = input("  Enter number (0-3): ").strip()
            if choice in ("1", "2", "3"):
                target = TARGET_FILES[int(choice) - 1]
            else:
                print("  Skipped.")
                return

        if rows < 1:
            print(f"  [!] '{suggested}' looks empty (0 data rows). Skipping {target}.")
            return

        captured[target] = tmp_path
        print(f"  [OK] {target} <- {suggested} ({rows:,} rows, {format_size(size)})")
        remaining = [f for f in TARGET_FILES if f not in captured]
        if remaining:
            print("  Remaining:", ", ".join(remaining))

    page.on("download", on_download)
    while len(captured) < len(TARGET_FILES):
        if page.is_closed():
            print("\n[!] Browser window was closed before all 3 CSVs were captured.")
            break
        page.wait_for_timeout(500)

    return captured


def show_summary(
    old_stats: dict[str, tuple[int, int]],
    new_stats: dict[str, tuple[int, int]],
    latest_dates: dict[str, str],
) -> None:
    print("\n" + "=" * 96)
    print(f"{'File':<35} {'Old Rows':>9} {'New Rows':>9} {'Old Size':>10} {'New Size':>10} {'Latest Date':>13}")
    print("-" * 96)
    for name in TARGET_FILES:
        old_r, old_s = old_stats.get(name, (0, 0))
        new_r, new_s = new_stats.get(name, (0, 0))
        ldate = latest_dates.get(name, "-")
        print(
            f"{name:<35} {old_r:>9,} {new_r:>9,} {format_size(old_s):>10} {format_size(new_s):>10} {ldate:>13}"
        )
    print("=" * 96)


def write_data_manifest() -> Path:
    """Regenerate data/manifest.json listing all CSV/Excel files currently in data/."""
    allowed_exts = {".csv", ".xlsx", ".xls"}
    files = sorted(
        p.name
        for p in DATA_DIR.iterdir()
        if p.is_file()
        and p.suffix.lower() in allowed_exts
        and not p.name.startswith("~$")
        and not p.name.startswith(".")
    )
    manifest_path = DATA_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps({"files": files}, indent=2) + "\n",
        encoding="utf-8",
    )
    return manifest_path


def find_existing_match(target_name: str) -> Path:
    """
    If data/ already contains a file matching target_name via LIKE rules
    (e.g., a manually downloaded portal CSV), replace that file in place;
    otherwise save under target_name.
    """
    exact = DATA_DIR / target_name
    if exact.is_file():
        return exact
    matches = []
    for p in DATA_DIR.iterdir():
        if not p.is_file() or p.suffix.lower() != ".csv":
            continue
        if p.name.startswith("~$") or p.name.startswith("."):
            continue
        _, _, header = inspect_csv(p)
        if classify_download(p.name, header) == target_name:
            matches.append(p)
    if matches:
        return sorted(matches, key=lambda x: x.stat().st_mtime, reverse=True)[0]
    return exact


def push_to_github(updated_files: list[str]) -> None:
    git_exe = find_git()
    if not git_exe:
        print("[!] git was not found on this PC. Please commit and push manually.")
        return

    rel_paths = [f"data/{name}" for name in updated_files]
    if (DATA_DIR / "manifest.json").is_file():
        rel_paths.append("data/manifest.json")
    today_str = dt.date.today().isoformat()
    msg = f"Update ABDM dashboard CSV data ({today_str})"

    print("\nStaging updated CSV files...")
    r = subprocess.run([git_exe, "add", "--", *rel_paths], cwd=REPO_DIR)
    if r.returncode != 0:
        print("[!] git add failed.")
        return

    # Check if there are actual changes to commit
    diff = subprocess.run([git_exe, "diff", "--cached", "--quiet"], cwd=REPO_DIR)
    if diff.returncode == 0:
        print("No data changes detected compared to the last commit. Nothing to push.")
        return

    # Preserve existing repo commit identity if global user.name/email aren't set
    has_name = subprocess.run(
        [git_exe, "config", "user.name"], cwd=REPO_DIR, capture_output=True, text=True
    ).stdout.strip()
    has_email = subprocess.run(
        [git_exe, "config", "user.email"], cwd=REPO_DIR, capture_output=True, text=True
    ).stdout.strip()

    commit_cmd = [git_exe]
    if not has_name:
        commit_cmd += ["-c", "user.name=User"]
    if not has_email:
        commit_cmd += ["-c", "user.email=user@example.com"]
    commit_cmd += ["commit", "-m", msg]

    r = subprocess.run(commit_cmd, cwd=REPO_DIR)
    if r.returncode != 0:
        print("[!] git commit failed.")
        return

    print("\nPushing to origin/main (GitHub Pages)...")
    r = subprocess.run([git_exe, "push", "origin", "main"], cwd=REPO_DIR)
    if r.returncode == 0:
        print("\n[OK] Successfully pushed to GitHub Pages!")
    else:
        print("\n[!] git push failed. You can push manually later.")


def main() -> int:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("[!] Playwright is not installed yet.")
        print("    Run: python -m pip install playwright")
        return 1

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    today = dt.date.today()

    # Record current file stats before updating (supports LIKE filenames)
    old_stats: dict[str, tuple[int, int]] = {}
    for name in TARGET_FILES:
        r, s, _ = inspect_csv(find_existing_match(name))
        old_stats[name] = (r, s)

    workflow_fn = load_workflow()
    mode_label = "AUTOMATIC (abdm_workflow.py)" if workflow_fn else "ASSISTED (manual click capture)"

    print("=" * 68)
    print("  ABDM HMIS Dashboard - CSV Auto-Updater")
    print(f"  Mode : {mode_label}")
    print(f"  State: {STATE_NAME}")
    print(f"  To   : {today.isoformat()}")
    print("=" * 68)
    print()

    with tempfile.TemporaryDirectory(prefix="abdm_dl_") as tmp:
        temp_dir = Path(tmp)
        with sync_playwright() as p:
            browser = launch_browser(p)
            context = browser.new_context(
                accept_downloads=True,
                no_viewport=True,
            )
            page = context.new_page()
            print(f"Opening {PORTAL_URL} ...")
            page.goto(PORTAL_URL, wait_until="domcontentloaded", timeout=60000)

            print("\n>>> Please log in (credentials, OTP & CAPTCHA) in the Chrome window.")
            input(">>> Once the ABDM Dashboard home page has loaded, press ENTER here... ")

            if workflow_fn:
                print("\nRunning automated download workflow...")
                downloaded: dict[str, Path] = workflow_fn(
                    page=page,
                    temp_dir=temp_dir,
                    state_name=STATE_NAME,
                    today=today,
                )
            else:
                downloaded = assisted_download_mode(page=page, temp_dir=temp_dir)

            try:
                browser.close()
            except Exception:
                pass

        # Validate & replace matching CSVs inside data/ (supports LIKE filenames, no backup folder)
        updated_files: list[str] = []
        new_stats: dict[str, tuple[int, int]] = dict(old_stats)

        for name in TARGET_FILES:
            src = downloaded.get(name)
            if not src or not src.is_file():
                print(f"[!] Missing download for {name} — keeping existing file unchanged.")
                continue
            rows, size, _ = inspect_csv(src)
            if rows < 1:
                print(f"[!] {name} is empty (0 data rows) — keeping existing file unchanged.")
                continue
            dest = find_existing_match(name)
            shutil.copyfile(src, dest)
            new_stats[name] = (rows, size)
            updated_files.append(dest.name)

        if updated_files:
            write_data_manifest()

    if not updated_files:
        print("\nNo files were updated.")
        return 1

    latest_dates: dict[str, str] = {}
    for name in TARGET_FILES:
        latest_dates[name] = get_latest_date(find_existing_match(name))

    show_summary(old_stats, new_stats, latest_dates)
    print(f"\nUpdated {len(updated_files)} of {len(TARGET_FILES)} CSV file(s) in data/.")

    ans = input("\nCommit and push these updates to GitHub Pages? (Y/N): ").strip().lower()
    if ans in ("y", "yes"):
        push_to_github(updated_files)
    else:
        print("Skipped GitHub push. Local data/ files are updated.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
