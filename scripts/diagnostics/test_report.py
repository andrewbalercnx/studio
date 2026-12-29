import hashlib
import unittest
from unittest.mock import patch
import report as r


class Tests(unittest.TestCase):
    def test_privacy_and_duplicates(self):
        pages = [dict(pageNumber=n, text='private name Coach Bodhi', scene=dict(presentCast=['private']))
                 for n in [1,18]]
        physical = [dict(pageNumber=n, manuscriptPage=1, artUrl='private') for n in [3,20]]
        data = r.analyse(dict(cast=[dict(castId='private')], text='private'), [], pages, physical)
        self.assertNotIn('private', str(data))
        self.assertEqual(data['pages'][1]['duplicateOf'], 1)
        self.assertEqual(data['pages'][0]['cast'], [0])
        self.assertEqual(data['physical'][1], [20,1,3,3,True])

    def test_scope(self):
        with patch.object(r,'get',return_value={'fields':{'ownerUid':{'stringValue':'other'}}}) as get:
            with self.assertRaises(ValueError):
                r.report('../other')
            get.assert_not_called()
            with self.assertRaises(ValueError):
                r.report('bk_'+'0'*24)
            self.assertEqual(get.call_count,1)

    def test_pagination(self):
        doc = {'fields':{'ownerUid':{'stringValue':'demo'},'index':{'integerValue':'1'}}}
        with patch.object(r,'PILOT',hashlib.sha256(b'demo').hexdigest()), patch.object(r,'get',
                side_effect=[{'documents':[doc],'nextPageToken':'abc'}, {'documents':[doc]}]):
            self.assertEqual(len(r.rows('test','index')),2)


if __name__ == '__main__':
    unittest.main()
