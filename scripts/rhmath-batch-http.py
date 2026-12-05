"""Bounded close-delimited NDJSON batch streaming for the loopback lab."""
import json


def stream_batch(request, batch_module, execute, validate_project, start, write, session=None):
    if not isinstance(request,dict) or set(request)!={'batch','workers'}:
        raise ValueError('invalid batch request')
    batch=request['batch']; workers=request['workers']
    prepared,_=batch_module.prepare_batch(batch,workers)
    for _,project,_ in prepared:
        validate_project(project)
        # Device concurrency policy is checked by prepare_batch for both CLI and HTTP.
    if session is not None:session.progress(len(prepared),0,0,None,'batch-running')
    start()
    def emit(row):
        data=(batch_module.encode(row)+'\n').encode('utf-8')
        if len(data)>5_100_000: raise ValueError('batch row exceeds streaming budget')
        try:write(data)
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            if session is not None:session.event.set()
            raise
        if session is not None and row.get('schema')=='rhmath-batch-project/1':
            session.progress(len(prepared),row['index'],row['index'],None,'batch-running')
    # A disconnected client cancels shared children; publication remains ordered.
    try:
        return batch_module.run_batch(batch,execute,emit,workers=workers,cancelled=session.cancelled if session is not None else None)
    except (BrokenPipeError,ConnectionResetError,TimeoutError):
        return None
    except Exception as exc:
        try:
            emit({'schema':'rhmath-batch-stream-error/1','error':str(exc)[:300]})
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            pass
        return None
