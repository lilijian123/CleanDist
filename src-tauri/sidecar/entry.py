"""Stdio transport for the existing desktop business services."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import contextlib
import json
import os
from pathlib import Path
import sys
import threading

from src.core import ai
from src.demo.workload import run_workload
from src.desktop.api import DesktopApi


def serve(settings_dir, host_pid=None):
    settings_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    ai.SECRET_ROOT = settings_dir
    protected = (host_pid, os.getppid()) if getattr(sys, "frozen", False) else (host_pid,)
    output = sys.stdout
    write_lock = threading.Lock()
    with contextlib.redirect_stdout(sys.stderr):
        api = DesktopApi()

        def send(id, reply):
            line = json.dumps({'id': id, 'reply': reply}, ensure_ascii=False, allow_nan=False)
            with write_lock:
                output.write(line + '\n')
                output.flush()

        shutdown_id = None
        try:
            with ThreadPoolExecutor(max_workers=1, thread_name_prefix='desktop-state') as snapshots:
                for line in sys.stdin:
                    request = json.loads(line)
                    id, action, payload = request['id'], request['action'], request['payload']
                    if action == '_stop_sidecar':
                        shutdown_id = id
                        break
                    if action == 'state':
                        snapshots.submit(lambda id=id: send(id, api.call('state')))
                        continue
                    if action == '_trace_text':
                        try:
                            reply = {'ok': True, 'data': api._processes.block_trace_export(**payload)}
                        except (OSError, ValueError, TypeError, RuntimeError) as error:
                            reply = {'ok': False, 'error': str(error)}
                    else:
                        key = payload.get('key')
                        if (action in ('process_stop', 'process_limit_apply')
                                and isinstance(key, list) and key and key[0] in protected):
                            reply = {'ok': False, 'error': '不能结束或限制 CleanDist 宿主进程'}
                        else:
                            if action == 'process_stop':
                                payload.update(force=False, descendants=False)
                            reply = api.call(action, payload)
                    send(id, reply)
        finally:
            api._shutdown()
        if shutdown_id is not None:
            send(shutdown_id, {'ok': True, 'data': None})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--settings-dir', type=Path)
    parser.add_argument('--host-pid', type=int)
    parser.add_argument('--demo-workload', type=Path)
    parser.add_argument('--duration', type=float, default=120)
    args = parser.parse_args()
    if getattr(sys, 'frozen', False):
        if 'LD_LIBRARY_PATH_ORIG' in os.environ:
            os.environ['LD_LIBRARY_PATH'] = os.environ['LD_LIBRARY_PATH_ORIG']
        else:
            os.environ.pop('LD_LIBRARY_PATH', None)
    if args.demo_workload:
        # The workload is a separate instance of the same bundled program.
        run_workload(args.demo_workload, args.duration)
    elif args.settings_dir:
        serve(args.settings_dir, args.host_pid)
    else:
        parser.error('expected --settings-dir or --demo-workload')
