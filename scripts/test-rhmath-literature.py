import importlib.util, pathlib, unittest, urllib.parse
P=pathlib.Path(__file__).with_name('rhmath-literature.py')
s=importlib.util.spec_from_file_location('lit',P);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class LiteratureTests(unittest.TestCase):
    def test_crossref(self):
        def get(url):
            p=urllib.parse.urlsplit(url)
            self.assertEqual(p.netloc,'api.crossref.org');self.assertEqual(urllib.parse.parse_qs(p.query)['query.bibliographic'],['graphene & optics'])
            item={'title':['A title'],'DOI':'10.1234/ABC','author':[{'family':'Li','given':'A'}],'published':{'date-parts':[[2024]]},'container-title':['Journal'],'URL':'https://evil.invalid'}
            return {'message':{'total-results':10,'items':[item,item,{'title':[]}]}}
        r=m.search('crossref','graphene & optics',3,get)
        self.assertEqual(len(r['records']),1);self.assertEqual(r['skipped'],2);self.assertEqual(r['records'][0]['doi'],'10.1234/abc');self.assertEqual(r['records'][0]['year'],2024);self.assertEqual(r['records'][0]['url'],'https://doi.org/10.1234/abc')
    def test_europepmc(self):
        def get(url):
            p=urllib.parse.urlsplit(url);self.assertEqual(p.netloc,'www.ebi.ac.uk');self.assertEqual(urllib.parse.parse_qs(p.query)['resultType'],['lite'])
            return {'hitCount':1,'resultList':{'result':[{'title':'B','authorString':'A Li, B Wu','pubYear':'2022','id':'123','source':'MED'}]}}
        r=m.search('europepmc','biology',1,get)
        self.assertEqual(r['records'][0]['authors'],['A Li','B Wu']);self.assertEqual(r['records'][0]['url'],'https://europepmc.org/article/MED/123')
    def test_rejections(self):
        def fail(url):self.fail('unexpected outbound request')
        for provider,q,n in [('bad','abc',1),('crossref','a',1),('crossref','a\nb',1),('crossref','abc',26),('crossref','abc',True)]:
            with self.assertRaises(ValueError):m.search(provider,q,n,fail)
        with self.assertRaises(ValueError):m.search('crossref','abc',1,lambda _: {})
        with self.assertRaises(ValueError):m.fetch('https://example.org/')
if __name__=='__main__':unittest.main()
