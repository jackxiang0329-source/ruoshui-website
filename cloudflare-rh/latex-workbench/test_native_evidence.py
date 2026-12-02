import unittest
from native_seed import check_experiment_evidence, seed_fingerprint, eligible_changes


class EvidenceTests(unittest.TestCase):
    def test_evidence(self):
        digest = 'a' * 64
        seed = {'main.aux': b'aux', 'main.toc': b'toc'}
        cold = {'projectSha256': digest}
        warm = {**cold, 'experimentalSeed': {'files': 2, 'bytes': 6, 'sha256': seed_fingerprint(seed)}}
        check_experiment_evidence(cold, digest, None)
        check_experiment_evidence(warm, digest, seed)
        for meta, expected, actual in [
            (cold, 'b' * 64, None), (warm, digest, None), (cold, digest, seed),
            (warm, digest, {**seed, 'main.toc': b'bad'}),
            ({**warm, 'experimentalSeed': {**warm['experimentalSeed'], 'bytes': 7}}, digest, seed),
            ({**warm, 'experimentalSeed': {**warm['experimentalSeed'], 'files': 1}}, digest, seed),
            ({'projectSha256': 'bad'}, 'bad', None),
        ]:
            with self.subTest(meta=meta, expected=expected), self.assertRaises(ValueError):
                check_experiment_evidence(meta, expected, actual)

    def test_config_and_structure_changes(self):
        base = {'main.tex': 'a'*64, 'chapter.tex': 'a'*64, 'rhmath-native-build.json': 'a'*64, 'style.sty': 'a'*64}
        edited = {**base, 'chapter.tex': 'b'*64}
        self.assertTrue(eligible_changes(base, edited, 'main.tex', 'xelatex'))
        for changed in ({**edited, 'rhmath-native-build.json': 'b'*64}, {**edited, 'style.sty': 'b'*64}, {**edited, 'extra.tex': 'b'*64}, {k:v for k,v in edited.items() if k != 'chapter.tex'}):
            self.assertFalse(eligible_changes(base, changed, 'main.tex', 'xelatex'))


if __name__ == '__main__':
    unittest.main()
