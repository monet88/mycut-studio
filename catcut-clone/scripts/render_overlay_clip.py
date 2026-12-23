import asyncio, inspect, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _render_overlay_clip_core as _m
if __name__ == "__main__":
    _r = _m.main()
    if inspect.iscoroutine(_r):
        asyncio.run(_r)
