import importlib.util
import pathlib
import threading
import time
import unittest

P = pathlib.Path(__file__).with_name('rhmath-ordered-pool.py')
s = importlib.util.spec_from_file_location('ordered_pool', P)
m = importlib.util.module_from_spec(s)
s.loader.exec_module(m)


class Tests(unittest.TestCase):
    def test_reorder_window(self):
        later = threading.Event()
        lock = threading.Lock()
        started = []
        published = []
        active = peak = 0

        def execute(i):
            nonlocal active, peak
            with lock:
                started.append(i)
                active += 1
                peak = max(peak, active)
            try:
                if i == 0:
                    if not later.wait(3):
                        raise RuntimeError('later task starved')
                    with lock:
                        self.assertLessEqual(len(started), 4)
                elif i == 3:
                    later.set()
                return i
            finally:
                with lock:
                    active -= 1

        m.ordered_run(range(12), execute, published.append, 2)
        self.assertEqual(published, list(range(12)))
        self.assertEqual(peak, 2)

    def test_publish_failure(self):
        started = []
        def execute(i):
            started.append(i)
            return i
        def publish(i):
            raise BrokenPipeError('disconnected')
        with self.assertRaises(BrokenPipeError):
            m.ordered_run(range(20), execute, publish, 2)
        self.assertLessEqual(len(started), 2)

    def test_execution_failure_is_ordered(self):
        out = []
        def execute(i):
            if i == 2:
                raise ValueError('fixture')
            return i
        with self.assertRaisesRegex(ValueError, 'fixture'):
            m.ordered_run(range(8), execute, out.append, 3)
        self.assertEqual(out, [0, 1])

    def test_limits_and_serial(self):
        out = []
        m.ordered_run(range(4), lambda i: i * 2, out.append, 1)
        self.assertEqual(out, [0, 2, 4, 6])
        for bad in (0, 5, True, 2.5):
            with self.assertRaises(ValueError):
                m.ordered_run([], lambda i: i, out.append, bad)
        for device in ('cuda', {'$ref': {'step': 1, 'path': ['device']}}):
            p = {'jobs': [{'parameters': {'device': device}}]}
            m.validate_parallel_devices(p, 1)
            with self.assertRaises(ValueError):
                m.validate_parallel_devices(p, 2)
        m.validate_parallel_devices({'jobs': [{'parameters': {'device': 'cpu'}}]}, 4)

if __name__ == '__main__':
    unittest.main()
