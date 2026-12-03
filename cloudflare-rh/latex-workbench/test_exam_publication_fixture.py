"""Pure acceptance policy tests, independent of a TeX installation."""
import io
import unittest
import zipfile
from exam_publication_fixture import exam_fixture, check_exam_text


class ExamPublicationTests(unittest.TestCase):
    def test_archive_isolation_and_shared_source(self):
        with zipfile.ZipFile(io.BytesIO(exam_fixture(False))) as questions, \
                zipfile.ZipFile(io.BytesIO(exam_fixture(True))) as solutions:
            common = {"exam/common.tex", "exam/sections/one.tex", "exam/sections/two.tex"}
            self.assertEqual(set(questions.namelist()), common | {"exam/main.tex"})
            self.assertEqual(set(solutions.namelist()) - set(questions.namelist()),
                             {"exam/answers/one.tex", "exam/answers/two.tex"})
            for name in common:
                self.assertEqual(questions.read(name), solutions.read(name))
            self.assertNotIn(b"\\def\\withsolutions", questions.read("exam/main.tex"))
            self.assertIn(b"\\def\\withsolutions", solutions.read("exam/main.tex"))

    def test_page_policy(self):
        one = "第一部分 微积分 第 1 题 第 2 题"
        two = "第二部分 线性代数 第 3 题 试卷结束"
        questions = "试题版 " + one + "\f试题版 " + two + "\f"
        solutions = "解析版 " + one + " 微积分参考解析\f解析版 " + two + " 线性代数参考解析\f"
        check_exam_text(questions, False)
        check_exam_text(solutions, True)
        for invalid, edition in ((questions.replace("第 2 题", ""), False),
                                 (questions.replace("试题版", "解析版", 1), False),
                                 (questions + "额外页面", False),
                                 (questions.replace("第 3 题", "第 3 题 分部积分得"), False),
                                 (solutions.replace("微积分参考解析", ""), True),
                                 (solutions.replace("线性代数参考解析", "微积分参考解析"), True)):
            with self.subTest(invalid=invalid), self.assertRaises(AssertionError):
                check_exam_text(invalid, edition)


if __name__ == "__main__":
    unittest.main()
