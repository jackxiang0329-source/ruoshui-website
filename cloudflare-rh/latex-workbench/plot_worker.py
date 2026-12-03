"""Bounded NumPy/Matplotlib plots for the trusted private RHMath operator."""
import ast
import base64
import io
import json
import math
import os
import resource
import sys
import tempfile


def calculate(task):
    import numpy as np
    import matplotlib
    from matplotlib.figure import Figure
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    if not isinstance(task, dict) or task.get('op') not in ('plot_function', 'plot_surface'):
        raise ValueError('unsupported plot')
    surface = task['op'] == 'plot_surface'
    if set(task) != {'op', 'expression', 'lower', 'upper'} | ({'yLower', 'yUpper'} if surface else set()):
        raise ValueError('invalid fields')
    def interval(lo, hi):
        if any(type(v) not in (int, float) or not math.isfinite(v) or abs(v) > 1000 for v in (lo, hi)) or not lo < hi:
            raise ValueError('invalid interval')
        return np.linspace(lo, hi, 41 if surface else 801)
    x = interval(task['lower'], task['upper'])
    variables = {'x': x}
    if surface:
        y = interval(task['yLower'], task['yUpper'])
        X, Y = np.meshgrid(x, y)
        variables = {'x': X, 'y': Y}
    expression = task['expression']
    if not isinstance(expression, str) or not expression.strip() or len(expression) > 512:
        raise ValueError('invalid expression')
    tree = ast.parse(expression.strip().replace('^', '**'), mode='eval')
    if sum(1 for _ in ast.walk(tree)) > 100:
        raise ValueError('expression too complex')
    funcs = {name: getattr(np, name) for name in ('sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'abs', 'sinh', 'cosh', 'tanh')}
    def visit(n, depth=0):
        if depth > 20:
            raise ValueError('expression too deep')
        go = lambda child: visit(child, depth + 1)
        if isinstance(n, ast.Constant) and type(n.value) in (int, float) and abs(n.value) <= 1e12:
            return float(n.value)
        if isinstance(n, ast.Name):
            if n.id in variables:
                return variables[n.id]
            if n.id in ('pi', 'E'):
                return math.pi if n.id == 'pi' else math.e
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)):
            return go(n.operand) if isinstance(n.op, ast.UAdd) else -go(n.operand)
        if isinstance(n, ast.BinOp):
            a, b = go(n.left), go(n.right)
            if isinstance(n.op, ast.Add): return np.add(a, b)
            if isinstance(n.op, ast.Sub): return np.subtract(a, b)
            if isinstance(n.op, ast.Mult): return np.multiply(a, b)
            if isinstance(n.op, ast.Div): return np.divide(a, b)
            if isinstance(n.op, ast.Pow) and np.ndim(b) == 0 and math.isfinite(float(b)) and abs(float(b)) <= 32:
                return np.power(a, b)
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in funcs and len(n.args) == 1 and not n.keywords:
            return funcs[n.func.id](go(n.args[0]))
        raise ValueError('unsupported syntax')
    with np.errstate(all='ignore'):
        z = np.broadcast_to(visit(tree.body), variables['x'].shape).astype(float, copy=True)
    valid = np.isfinite(z) & (np.abs(z) <= 1e12)
    if not np.any(valid):
        raise ValueError('no plottable samples')
    z[~valid] = np.nan
    fig = Figure(figsize=(7, 4.5), dpi=140, facecolor='white', layout='constrained')
    FigureCanvasAgg(fig)
    if surface:
        ax = fig.add_subplot(111, projection='3d')
        ax.plot_surface(X, Y, z, cmap='viridis', linewidth=0, antialiased=True)
        ax.set(xlabel='x', ylabel='y', zlabel='z', title='Sampled surface')
    else:
        ax = fig.add_subplot(111)
        # Scatter-only samples avoid falsely connecting across unobserved poles.
        ax.scatter(x[valid], z[valid], s=4, color='#245a75', linewidths=0)
        ax.set(xlabel='x', ylabel='f(x)', title='Sampled function')
        ax.grid(alpha=.25)
    buffer = io.BytesIO()
    fig.savefig(buffer, format='png', dpi=140)
    data = buffer.getvalue()
    if len(data) > 512 * 1024:
        raise ValueError('plot exceeds image limit')
    return {'engine': 'Matplotlib', 'version': matplotlib.__version__, 'numpyVersion': np.__version__, 'status': 'computed', 'input': task, 'result': {'kind': 'scientific-plot', 'samples': int(z.size), 'validSamples': int(valid.sum()), 'pngBase64': base64.b64encode(data).decode('ascii')}, 'scope': 'Finite numerical samples only; missed discontinuities, excluded points and interpolation require review. Surface facets are approximate.'}


def main():
    resource.setrlimit(resource.RLIMIT_CPU, (8, 9))
    resource.setrlimit(resource.RLIMIT_AS, (1024 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    try:
        raw = sys.stdin.buffer.read(8193)
        if len(raw) > 8192:
            raise ValueError('input too large')
        with tempfile.TemporaryDirectory(prefix='rhmath-mpl-') as directory:
            os.environ['MPLCONFIGDIR'] = directory
            os.environ['MPLBACKEND'] = 'Agg'
            result = calculate(json.loads(raw))
        sys.stdout.write(json.dumps(result, ensure_ascii=False, allow_nan=False))
    except (ValueError, TypeError, SyntaxError, ArithmeticError, ImportError, RuntimeError, MemoryError, OSError):
        sys.stdout.write('{"error":"unsupported or unavailable plot"}')

if __name__ == '__main__':
    main()
