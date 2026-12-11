import datetime as dt
import unittest
import xml.etree.ElementTree as ET
from task_config import task_xml,NS
from benchmark import benchmark

class TaskTests(unittest.TestCase):
    def test_xml_and_quoting(self):
        data=task_xml("D:\\Research & Notes\\","C:\\Program Files\\Ruoshui\\tool.exe",
                      "04:30",start_date=dt.date(2026,12,11))
        x=ET.fromstring(data)
        ns={"t":NS}
        self.assertEqual(x.findtext(".//t:Command",namespaces=ns),r"C:\Program Files\Ruoshui\tool.exe")
        self.assertIn('"D:\\Research & Notes"',x.findtext(".//t:Arguments",namespaces=ns))
        self.assertEqual(x.findtext(".//t:StartBoundary",namespaces=ns),"2026-12-11T04:30:00")
        self.assertEqual(x.findtext(".//t:RunLevel",namespaces=ns),"LeastPrivilege")
        self.assertEqual(x.findtext(".//t:MultipleInstancesPolicy",namespaces=ns),"IgnoreNew")

    def test_source_script_mode(self):
        x=ET.fromstring(task_xml("C:\\",r"C:\Python312\python.exe",script=r"D:\my tools\desktop.py"))
        self.assertEqual(x.findtext(".//t:Arguments",namespaces={"t":NS}),'"D:\\my tools\\desktop.py" --scheduled-scan C:\\')

    def test_reject_invalid(self):
        for p in ["C:foo",r"\\server\share",r"C:\dir\..\data",'C:\\a"b']:
            with self.subTest(path=p),self.assertRaises(ValueError):
                task_xml(p,r"C:\tool.exe")
        with self.assertRaises(ValueError):
            task_xml("C:\\",r"C:\tool.exe","25:00")

class BenchmarkTests(unittest.TestCase):
    def test_small_fixture(self):
        result=benchmark(50)
        self.assertEqual(result["files"],50)
        self.assertGreater(result["scan_files_per_second"],0)
        self.assertGreater(result["db_pages_bytes"],0)
        self.assertGreaterEqual(result["synthetic_mft_mapping_seconds"],0)

if __name__=="__main__":
    unittest.main()
