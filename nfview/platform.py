"""Platform functionality for NFView."""
from __future__ import annotations
import ctypes
import os
import subprocess
import sys
from pathlib import Path


def native_menu_is_active():
    """Whether this UI thread is inside a Windows native menu tracking loop."""
    if sys.platform != "win32":
        return False

    from ctypes import wintypes

    class GUIThreadInfo(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD), ("flags", wintypes.DWORD),
            ("hwndActive", wintypes.HWND), ("hwndFocus", wintypes.HWND),
            ("hwndCapture", wintypes.HWND), ("hwndMenuOwner", wintypes.HWND),
            ("hwndMoveSize", wintypes.HWND), ("hwndCaret", wintypes.HWND),
            ("rcCaret", wintypes.RECT),
        ]

    info = GUIThreadInfo(cbSize=ctypes.sizeof(GUIThreadInfo))
    thread_id = ctypes.windll.kernel32.GetCurrentThreadId()
    if not ctypes.windll.user32.GetGUIThreadInfo(thread_id, ctypes.byref(info)):
        return False
    # GUI_INMENUMODE | GUI_SYSTEMMENUMODE | GUI_POPUPMENUMODE
    return bool(info.flags & 0x1c)


def configure_display():
    """Prevent Windows from bitmap-stretching the Tk window on scaled displays."""
    if sys.platform != "win32":
        return
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("NFView.Desktop.Icon3")
    except (AttributeError,OSError):
        pass
    try:
        if ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return
    except (AttributeError, OSError):
        pass
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except (AttributeError, OSError):
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except (AttributeError, OSError):
            pass


def enable_dark_titlebar(window) -> None:
    """Apply Windows 10/11 dark title bar & caption color cleanly."""
    if sys.platform != "win32":
        return
    try:
        window.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(window.winfo_id()) or window.winfo_id()
        if not hwnd:
            return
        dwm = ctypes.windll.dwmapi.DwmSetWindowAttribute
        dark = ctypes.c_int(1)
        # 20 = DWMWA_USE_IMMERSIVE_DARK_MODE (Win11 / Win10 20H1+), 19 = older Win10
        for attr in (20, 19):
            dwm(hwnd, attr, ctypes.byref(dark), ctypes.sizeof(dark))
        # 35 = DWMWA_CAPTION_COLOR (COLORREF BGR for #202020 -> 0x00202020)
        caption_bgr = ctypes.c_int(0x00202020)
        dwm(hwnd, 35, ctypes.byref(caption_bgr), ctypes.sizeof(caption_bgr))
    except Exception:
        pass

def _photoshop_from_registry() -> Path | None:
    """Photoshop's installer registers its exe under Windows "App Paths"."""
    if sys.platform != "win32":
        return None
    import winreg

    key_path = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Photoshop.exe"
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        try:
            with winreg.OpenKey(hive, key_path) as key:
                value, _ = winreg.QueryValueEx(key, "")
        except OSError:
            continue
        candidate = Path(str(value).strip('"'))
        if candidate.is_file():
            return candidate
    return None


def _year_sort_key(path: Path) -> int:
    digits = "".join(character for character in path.parent.name if character.isdigit())
    return int(digits) if digits else 0


def find_photoshop() -> Path | None:
    """Locate the newest installed Photoshop, including future yearly releases."""
    found = _photoshop_from_registry()
    if found is not None:
        return found
    candidates: list[Path] = []
    for program_files in filter(None, (os.environ.get("ProgramFiles"), os.environ.get("ProgramW6432"), os.environ.get("ProgramFiles(x86)"))):
        adobe = Path(program_files) / "Adobe"
        try:
            candidates.extend(path for path in adobe.glob("Adobe Photoshop*/Photoshop.exe") if path.is_file())
        except OSError:
            continue
    return max(candidates, key=_year_sort_key) if candidates else None


def open_in_photoshop(path: Path) -> None:
    photoshop = find_photoshop()
    if photoshop is not None:
        subprocess.Popen([str(photoshop), str(path)])
        return

    if hasattr(os, "startfile"):
        os.startfile(str(path))
        return

    raise FileNotFoundError("Adobe Photoshop was not found, and this platform has no associated-file opener.")


def reveal_in_explorer(path: Path) -> None:
    """Open the OS file manager with the given file highlighted."""
    target = path.resolve()
    if not target.exists():
        raise FileNotFoundError("This photo is missing or offline. Reconnect its drive or choose another photo.")
    if sys.platform == "win32":
        normalized = os.path.normpath(str(target))
        subprocess.Popen(f'explorer.exe /select,"{normalized}"')
        return
    if sys.platform == "darwin":
        subprocess.Popen(["open", "-R", str(target)])
        return
    subprocess.Popen(["xdg-open", str(target.parent)])


def launch_config_paths(filename: str) -> list[Path]:
    """Places for app-wide settings: beside the app, then the user's LocalAppData.

    The folder beside a packaged exe may be read-only (Program Files, a locked
    ZIP extraction), so LocalAppData is the writable fallback.
    """
    base = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent.parent
    paths = [base / filename]
    local = os.environ.get("LOCALAPPDATA")
    if local:
        paths.append(Path(local) / "NFView" / "settings.json")
    return paths


def read_launch_config(filename: str) -> dict:
    """Return the most recently saved app-wide settings."""
    import json

    newest: tuple[float, dict] | None = None
    for path in launch_config_paths(filename):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            modified = path.stat().st_mtime
        except (OSError, ValueError):
            continue
        if isinstance(data, dict) and (newest is None or modified > newest[0]):
            newest = (modified, data)
    return newest[1] if newest else {}


def write_launch_config(filename: str, settings: dict, skip: Path | None = None) -> bool:
    """Write app-wide settings to the first writable location."""
    import json

    text = json.dumps(settings, indent=2)
    for path in launch_config_paths(filename):
        if skip is not None and path == skip:
            return True
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_name(path.name + ".tmp")
            temporary.write_text(text, encoding="utf-8")
            temporary.replace(path)
            return True
        except OSError:
            continue
    return False
