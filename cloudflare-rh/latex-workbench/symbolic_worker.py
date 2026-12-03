"""Bounded SymPy worker for the trusted private RHMath operator, not a public sandbox."""
import ast
import json
import resource
import sys

MAX_INPUT = 8192
MAX_OUTPUT = 32768


def calculate(task):
    import sympy as s
    from sympy.calculus.util import continuous_domain
    if not isinstance(task, dict) or set(task) - {"op", "expression", "variable", "point", "direction", "lower", "upper", "order"}:
        raise ValueError("invalid task fields")
    op = task.get("op")
    if op not in ("simplify", "expand", "factor", "differentiate", "integrate", "definite_integral", "limit", "series", "solve"):
        raise ValueError("unsupported operation")
    names = {n: s.Symbol(n, real=True) for n in ("x", "y", "z", "t")}
    variable = task.get("variable", "x")
    if variable not in names:
        raise ValueError("variable must be x, y, z or t")
    x = names[variable]
    funcs = {n: getattr(s, n) for n in ("sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "exp", "log", "sqrt", "Abs")}

    def parse(value, bound=False):
        if not isinstance(value, str) or not value.strip() or len(value) > 512:
            raise ValueError("expression length must be 1–512")
        source = value.strip().replace("^", "**")
        tree = ast.parse(source, mode="eval")
        if sum(1 for _ in ast.walk(tree)) > 100:
            raise ValueError("expression too complex")

        def visit(node, depth=0):
            if depth > 20:
                raise ValueError("expression nesting too deep")
            descend = lambda child: visit(child, depth + 1)
            if isinstance(node, ast.Constant) and type(node.value) in (int, float):
                raw = ast.get_source_segment(source, node)
                if not raw or len(raw) > 40 or not all(c in "0123456789." for c in raw):
                    raise ValueError("only decimal literals are supported")
                return s.Rational(raw)
            if isinstance(node, ast.Name):
                if node.id in names and not bound:
                    return names[node.id]
                if node.id in ("pi", "E") or bound and node.id == "oo":
                    return getattr(s, node.id)
            if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
                a = descend(node.operand)
                return a if isinstance(node.op, ast.UAdd) else s.Mul(-1, a, evaluate=False)
            if isinstance(node, ast.BinOp):
                a, b = descend(node.left), descend(node.right)
                if isinstance(node.op, ast.Add):
                    return s.Add(a, b, evaluate=False)
                if isinstance(node.op, ast.Sub):
                    return s.Add(a, s.Mul(-1, b, evaluate=False), evaluate=False)
                if isinstance(node.op, ast.Mult):
                    return s.Mul(a, b, evaluate=False)
                if isinstance(node.op, ast.Div):
                    return s.Mul(a, s.Pow(b, -1, evaluate=False), evaluate=False)
                if isinstance(node.op, ast.Pow):
                    exponent = s.cancel(b)
                    if not exponent.is_Rational or abs(exponent) > 32 or exponent.q > 32:
                        raise ValueError("power must be a bounded rational constant")
                    return s.Pow(a, exponent, evaluate=False)
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in funcs and len(node.args) == 1 and not node.keywords:
                return funcs[node.func.id](descend(node.args[0]), evaluate=False)
            raise ValueError("unsupported expression syntax")
        result = visit(tree.body)
        if bound:
            result = s.simplify(result)
        if bound and (result.free_symbols or result.is_extended_real is not True):
            raise ValueError("bound must be a real constant or infinity")
        return result

    expr = parse(task.get("expression"))
    order = task.get("order", 1 if op == "differentiate" else 6)
    if type(order) is not int or not 1 <= order <= 12:
        raise ValueError("order must be 1–12")
    scope = "Real symbols; original domain and assumptions require separate verification."
    if op == "differentiate":
        result = s.diff(expr, x, order)
    elif op == "integrate":
        result = s.integrate(expr, x)
        scope += " Add an arbitrary integration constant on each valid interval."
    elif op == "definite_integral":
        result = s.integrate(expr, (x, parse(task.get("lower"), True), parse(task.get("upper"), True)))
        scope += " Convergence and singularities require separate review."
    elif op == "limit":
        direction = task.get("direction", "+-")
        if direction not in ("+", "-", "+-"):
            raise ValueError("invalid limit direction")
        result = s.limit(expr, x, parse(task.get("point", "0"), True), dir=direction)
    elif op == "series":
        result = s.series(expr, x, parse(task.get("point", "0"), True), order)
    elif op == "solve":
        if expr.free_symbols - {x}:
            raise ValueError("real equation solving supports one variable")
        domain = continuous_domain(expr, x, s.S.Reals)
        result = s.Intersection(s.solveset(expr, x, domain=s.S.Reals), domain)
        scope += " Solves expression = 0 over the computed real domain."
    else:
        result = {"simplify": s.simplify, "expand": s.expand, "factor": s.factor}[op](expr)
    status = "unresolved" if result.has(s.Integral, s.Derivative, s.Limit, s.ConditionSet, s.nan, s.zoo) else "computed"
    return {"engine": "SymPy", "version": s.__version__, "status": status, "input": task,
            "result": str(result), "latex": s.latex(result), "scope": scope}


def main():
    resource.setrlimit(resource.RLIMIT_CPU, (8, 9))
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise ValueError("input too large")
        result = calculate(json.loads(raw))
        payload = json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(payload) > MAX_OUTPUT:
            raise ValueError("result too large")
        sys.stdout.buffer.write(payload)
    except (ValueError, TypeError, SyntaxError, ArithmeticError, NotImplementedError, RecursionError, ImportError):
        sys.stdout.write('{"error":"unsupported, undefined, or unavailable symbolic computation"}')


if __name__ == "__main__":
    main()
