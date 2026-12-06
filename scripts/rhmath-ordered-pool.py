"""Bounded ordered publication with independent work-conserving execution slots."""
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED


def ordered_run(items, execute, publish, workers, cancelled=None):
    if type(workers) is not int or not 1 <= workers <= 4:
        raise ValueError('workers must be 1–4')
    cancelled = cancelled if cancelled is not None else lambda: False
    if workers == 1:
        for item in items:
            if cancelled():break
            publish(execute(item))
        return
    # At most twice the execution slots can be outstanding, including completed
    # results waiting for an earlier item. Keep checkpoint publication ordered.
    window = workers * 2
    iterator = iter(enumerate(items))
    running = {}
    ready = {}
    next_index = 0
    exhausted = False
    with ThreadPoolExecutor(max_workers=workers) as pool:
        def fill():
            nonlocal exhausted
            while not exhausted and not cancelled() and len(running) < workers and len(running) + len(ready) < window:
                try:
                    index, item = next(iterator)
                except StopIteration:
                    exhausted = True
                    break
                running[pool.submit(execute, item)] = index
        try:
            fill()
            while running or ready:
                if running:
                    done, _ = wait(running, return_when=FIRST_COMPLETED)
                    for future in done:
                        ready[running.pop(future)] = future
                while next_index in ready:
                    publish(ready.pop(next_index).result())
                    next_index += 1
                fill()
        finally:
            for future in running:
                future.cancel()


def validate_parallel_devices(project, workers):
    if type(workers) is not int or not 1 <= workers <= 4:
        raise ValueError('workers must be 1–4')
    if workers > 1:
        for job in project['jobs']:
            if not isinstance(job, dict):
                raise ValueError('invalid job')
            parameters = job.get('parameters', {})
            if not isinstance(parameters, dict):
                raise ValueError('invalid job parameters')
            device = parameters.get('device')
            if device == 'cuda' or isinstance(device, dict):
                raise ValueError('GPU or dynamic device tasks require one worker')
