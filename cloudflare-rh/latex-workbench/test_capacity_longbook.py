import unittest
from capacity_longbook import expand_book

class LongBookFixtureTests(unittest.TestCase):
    def test_deterministic_and_preserves_original(self):
        original = b"\\begin{document}\noriginal\n\\printindex\n\\end{document}\n"
        result, tokens = expand_book(original)
        self.assertEqual((result, tokens), expand_book(original))
        self.assertTrue(result.startswith(original.split(b"\\end{document}")[0]))
        self.assertTrue(result.endswith(b"\\end{document}\n"))
        self.assertEqual(result.count(b"\\clearpage"), 100)
        self.assertEqual(len(set(tokens)), 100)
        self.assertTrue(all(result.count(x.encode()) == 1 for x in tokens))
        self.assertEqual(result.count(b"\\end{document}"), 1)

    def test_invalid_input_refused(self):
        for source in (b"", b"\\end{document} extra", b"\\end{document}\\end{document}"):
            with self.assertRaises(ValueError):
                expand_book(source)
