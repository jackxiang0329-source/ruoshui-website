"""Bounded close-delimited NDJSON batch streaming for the loopback lab."""
import json


def stream_batch(request, batch_module, execute, validate_project, start, write):
    if not isinstance(request,dict) or set(request)!={'batch','workers'}:
        raise ValueError('invalid batch request')
    batch=request['batch']; workers=request['workers']
    prepared,_=batch_module.prepare_batch(batch,workers)
    for _,project,_ in prepared:
        validate_project(project)
        if workers>1 and any(j['parameters'].get('device')=='cuda' or isinstance(j['parameters'].get('device'),dict) for j in project['jobs']):
            raise ValueError('GPU or dynamic device tasks require one worker')
    start()
    def emit(row):
        data=(batch_module.encode(row)+'\n').encode('utf-8')
        if len(data)>5_100_000: raise ValueError('batch row exceeds streaming budget')
        write(data)
    # Client disconnection stops publishing and prevents scheduling further projects;
    # already started subprocesses retain their existing per-job time limits.
    try:
        return batch_module.run_batch(batch,execute,emit,workers=workers)
    except (BrokenPipeError,ConnectionResetError,TimeoutError):
        return None
    except Exception as exc:
        try:
            emit({'schema':'rhmath-batch-stream-error/1','error':str(exc)[:300]})
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            pass
        return None
