# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['image_screener.py'],
    pathex=[],
    binaries=[],
    datas=[
        (str(__import__("pathlib").Path(SPECPATH) / "nfview" / "assets"), "nfview/assets"),
        (str(__import__("pathlib").Path(SPECPATH) / "nfview" / "web_dist"), "nfview/web_dist"),
    ],
    hiddenimports=['send2trash'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='NFView',
    icon=str(__import__('pathlib').Path(SPECPATH)/'assets'/'NFView.ico'),
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
