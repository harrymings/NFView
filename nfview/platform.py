"""Platform functionality for NFView."""
from __future__ import annotations
from dataclasses import dataclass
import ctypes
import os
import subprocess
import sys
import threading
import time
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


@dataclass
class _EditorLaunchRecord:
    launched_at: float
    cooldown: float
    seen_camera_raw_hwnd: int = 0


_EDITOR_LAUNCH_LOCK = threading.Lock()
_EDITOR_LAUNCHES: dict[str, _EditorLaunchRecord] = {}


def reset_editor_launch_state() -> None:
    """Clear tracked editor launch records (used by tests)."""
    with _EDITOR_LAUNCH_LOCK:
        _EDITOR_LAUNCHES.clear()


def _find_window_by_class(class_name: str) -> int:
    """Return the first visible top-level HWND matching class_name on Windows, else 0."""
    if sys.platform != "win32":
        return 0
    try:
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        class_buf = ctypes.create_unicode_buffer(128)
        found_hwnd = 0

        @enum_proc_type
        def _visit(hwnd: int, _lparam: int) -> bool:
            nonlocal found_hwnd
            if not user32.IsWindowVisible(hwnd):
                return True
            user32.GetClassNameW(hwnd, class_buf, 128)
            if class_buf.value == class_name:
                found_hwnd = int(hwnd)
                return False
            return True

        user32.EnumWindows(_visit, 0)
        return found_hwnd
    except Exception:
        return 0


def _focus_window(hwnd: int) -> bool:
    """Bring an existing editor or Camera Raw window to the foreground on Windows."""
    if sys.platform != "win32" or not hwnd:
        return False
    try:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        fg_hwnd = user32.GetForegroundWindow()
        fg_tid = user32.GetWindowThreadProcessId(fg_hwnd, None) if fg_hwnd else 0
        cur_tid = kernel32.GetCurrentThreadId()
        attached = False
        if fg_tid and cur_tid and fg_tid != cur_tid:
            attached = bool(user32.AttachThreadInput(cur_tid, fg_tid, True))
        try:
            user32.BringWindowToTop(hwnd)
            user32.SetForegroundWindow(hwnd)
        finally:
            if attached:
                user32.AttachThreadInput(cur_tid, fg_tid, False)
        return True
    except Exception:
        return False


def _focus_photoshop_async(norm_key: str, timeout: float = 6.0) -> None:
    """Watch briefly for Camera Raw / Photoshop to appear and bring it to front."""
    if sys.platform != "win32":
        return

    def _worker() -> None:
        deadline = time.monotonic() + timeout
        focused_ps = False
        while time.monotonic() < deadline:
            acr_hwnd = _find_window_by_class("CameraRaw_WindowClass")
            if acr_hwnd:
                with _EDITOR_LAUNCH_LOCK:
                    rec = _EDITOR_LAUNCHES.get(norm_key)
                    if rec is not None:
                        rec.seen_camera_raw_hwnd = acr_hwnd
                _focus_window(acr_hwnd)
                return
            if not focused_ps:
                ps_hwnd = _find_window_by_class("Photoshop")
                if ps_hwnd:
                    _focus_window(ps_hwnd)
                    focused_ps = True
            time.sleep(0.25)

    threading.Thread(target=_worker, daemon=True).start()


def open_in_editor(path: Path, editor_path: str = "") -> bool:
    """Open ``path`` in ``editor_path`` or Photoshop, deduplicating active Camera Raw launches.

    Returns ``True`` when a new open command was dispatched, or ``False`` when the
    same file is already opening or currently active inside Adobe Camera Raw.
    """
    resolved = Path(os.path.normpath(str(path.resolve())))
    if not resolved.is_file():
        raise FileNotFoundError("This photo is missing or offline. Reconnect its drive or choose another photo.")

    custom_exe: Path | None = None
    if editor_path.strip():
        custom_exe = Path(editor_path.strip())
        if not custom_exe.is_file():
            raise FileNotFoundError("Configured external editor could not be found.")

    photoshop_exe = custom_exe if custom_exe is not None else find_photoshop()
    is_photoshop = photoshop_exe is not None and photoshop_exe.stem.lower().startswith("photoshop")
    norm_key = os.path.normcase(str(resolved))

    with _EDITOR_LAUNCH_LOCK:
        now = time.monotonic()
        acr_hwnd = _find_window_by_class("CameraRaw_WindowClass") if is_photoshop else 0
        ps_hwnd = _find_window_by_class("Photoshop") if is_photoshop else 0

        if is_photoshop and not acr_hwnd:
            # Clear records from a Camera Raw dialog session that has already been closed.
            closed_keys = [k for k, rec in _EDITOR_LAUNCHES.items() if rec.seen_camera_raw_hwnd != 0]
            for k in closed_keys:
                _EDITOR_LAUNCHES.pop(k, None)

        rec = _EDITOR_LAUNCHES.get(norm_key)
        if rec is not None:
            if acr_hwnd:
                rec.seen_camera_raw_hwnd = acr_hwnd
                _focus_window(acr_hwnd)
                return False
            if rec.seen_camera_raw_hwnd == 0 and (now - rec.launched_at) < rec.cooldown:
                if ps_hwnd:
                    _focus_window(ps_hwnd)
                return False

        if photoshop_exe is not None:
            subprocess.Popen([str(photoshop_exe), str(resolved)])
        elif hasattr(os, "startfile"):
            os.startfile(str(resolved))
        else:
            raise FileNotFoundError("Adobe Photoshop was not found, and this platform has no associated-file opener.")

        cooldown = (5.0 if ps_hwnd else 15.0) if is_photoshop else 3.0
        _EDITOR_LAUNCHES[norm_key] = _EditorLaunchRecord(
            launched_at=now,
            cooldown=cooldown,
            seen_camera_raw_hwnd=acr_hwnd,
        )

    if is_photoshop:
        if acr_hwnd:
            _focus_window(acr_hwnd)
        else:
            _focus_photoshop_async(norm_key)
    return True


def open_in_photoshop(path: Path) -> bool:
    return open_in_editor(path)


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
