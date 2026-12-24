import asyncio, inspect, os, sys
_utils_dir = os.path.dirname(os.path.abspath(__file__))
_packages_dir = os.path.normpath(os.path.join(_utils_dir, "..", "packages"))
for _p in (_packages_dir, _utils_dir):
    if _p not in sys.path:
        sys.path.insert(0, _p)
import _batch_zero_tts_core as _m
if __name__ == "__main__":
    _r = _m.main()
    if inspect.iscoroutine(_r):
        asyncio.run(_r)
