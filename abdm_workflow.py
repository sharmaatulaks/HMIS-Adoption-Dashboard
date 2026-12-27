"""
Automated download workflow for ABDM Dashboard -> Reporting Solutions.

Generated from the one-time Playwright recording (with login/CAPTCHA lines
strictly excluded — you always log in manually in Chrome).
"""

from __future__ import annotations

import datetime as dt
import os
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from playwright.sync_api import Page


# Export As CSV icon indices observed on the "Reporting Solutions" tab
EXPORT_CSV_INDICES = (3, 4, 5)


def _select_state_if_needed(page: Page, state_name: str) -> None:
    """
    If a State/UT <select> exists and is not already set to DNH & DD, select it.
    (UT-level logins typically default to DNH & DD automatically.)
    """
    target_l = state_name.lower()
    selects = page.locator("select")
    try:
        count = selects.count()
    except Exception:
        return

    for i in range(count):
        sel = selects.nth(i)
        try:
            options = sel.evaluate(
                """el => Array.from(el.options).map(o => ({
                    value: o.value,
                    text: (o.textContent || '').trim(),
                    selected: o.selected
                }))"""
            )
        except Exception:
            continue

        match = next(
            (
                o
                for o in options
                if target_l in o["text"].lower()
                or "dadra and nagar haveli" in o["text"].lower()
            ),
            None,
        )
        if not match:
            continue

        if match["selected"]:
            print(f"  [OK] State/UT already selected: {match['text']}")
            return

        sel.select_option(match["value"])
        print(f"  [OK] Selected State/UT: {match['text']}")
        page.wait_for_timeout(1500)
        return

    print("  [i] State/UT dropdown not a standard <select> (keeping current selection).")


def _ensure_all_filter_default(page: Page, combobox_index: int, label: str) -> None:
    """Ensure optional filter combobox stays on '' (All), matching the recorded pass."""
    try:
        cb = page.get_by_role("combobox").nth(combobox_index)
        if cb.count() == 0:
            return
        current = cb.input_value(timeout=3000)
        if current != "":
            cb.select_option("")
            print(f"  [OK] Reset {label} filter to All")
            page.wait_for_timeout(1000)
    except Exception:
        pass


def download_reports(
    page: Page,
    temp_dir: Path,
    state_name: str,
    today: dt.date,
) -> dict[str, Path]:
    from abdm_updater import TARGET_FILES, classify_download, format_size, inspect_csv

    captured: dict[str, Path] = {}

    print("  Opening 'Reporting Solutions' tab...")
    rep_btn = page.get_by_role("button", name="Reporting Solutions")
    rep_btn.wait_for(state="visible", timeout=30000)
    rep_btn.click()

    # Wait for the report cards and Export As CSV buttons to render
    export_btns = page.get_by_title("Export As CSV")
    export_btns.nth(max(EXPORT_CSV_INDICES)).wait_for(state="visible", timeout=45000)
    page.wait_for_timeout(2000)

    # Ensure State/UT is DNH & DD (if selectable)
    _select_state_if_needed(page, state_name)

    # Keep the recorded filter dropdowns on All ("")
    _ensure_all_filter_default(page, 3, "Solution/KYC")
    _ensure_all_filter_default(page, 5, "HMIS")

    # Wait briefly for any triggered table refresh
    try:
        page.wait_for_load_state("networkidle", timeout=15000)
    except Exception:
        pass

    print(f"  Downloading {len(EXPORT_CSV_INDICES)} CSV report(s) (date range through {today.isoformat()})...")
    for idx in EXPORT_CSV_INDICES:
        btn = export_btns.nth(idx)
        print(f"  -> Clicking 'Export As CSV' #{idx + 1} ...")
        try:
            btn.scroll_into_view_if_needed(timeout=10000)
            with page.expect_download(timeout=120000) as dl_info:
                btn.click()
            download = dl_info.value
        except Exception as exc:
            print(f"  [!] Export #{idx + 1} failed: {exc}")
            continue

        suggested = download.suggested_filename or f"export_{idx}.csv"
        tmp_path = temp_dir / f"{len(os.listdir(temp_dir))}_{suggested}"
        download.save_as(str(tmp_path))

        rows, size, header = inspect_csv(tmp_path)
        target = classify_download(suggested, header)
        if not target:
            print(f"  [?] Could not auto-identify '{suggested}' ({rows:,} rows, {format_size(size)}).")
            print("      Which target file is this?")
            for i, name in enumerate(TARGET_FILES, 1):
                print(f"        {i}. {name}")
            print("        0. Ignore")
            choice = input("      Enter number (0-3): ").strip()
            if choice in ("1", "2", "3"):
                target = TARGET_FILES[int(choice) - 1]
            else:
                continue

        if rows < 1:
            print(f"  [!] '{suggested}' is empty (0 rows). Skipping {target}.")
            continue

        captured[target] = tmp_path
        print(f"  [OK] {target} <- {suggested} ({rows:,} rows, {format_size(size)})")

    # Safety net: if any of the 3 expected files wasn't captured automatically,
    # keep Chrome open and let the user click that missing Download button once.
    missing = [f for f in TARGET_FILES if f not in captured]
    if missing:
        print("\n  [!] Still missing:", ", ".join(missing))
        print("  You can click Download for the missing report(s) in the Chrome window now,")
        print("  or close the Chrome window to continue with the files already downloaded.")

        def on_extra_download(download):
            suggested = download.suggested_filename or "download.csv"
            tmp_path = temp_dir / f"{len(os.listdir(temp_dir))}_{suggested}"
            try:
                download.save_as(str(tmp_path))
            except Exception as exc:
                print(f"  [!] Failed saving '{suggested}': {exc}")
                return
            rows, size, header = inspect_csv(tmp_path)
            target = classify_download(suggested, header)
            if target and rows >= 1:
                captured[target] = tmp_path
                print(f"  [OK] {target} <- {suggested} ({rows:,} rows, {format_size(size)})")

        page.on("download", on_extra_download)
        while len(captured) < len(TARGET_FILES) and not page.is_closed():
            page.wait_for_timeout(500)

    return captured
