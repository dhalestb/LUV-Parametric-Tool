"""C.1b. Validate current sheets and reproduce the archived F1 regression."""
import unittest

import numpy as np
import pymupdf as fitz

import section_visibility as vis


class SectionVisibility(unittest.TestCase):
    def test_exported_sections(self):
        results = vis.check_exports(vis.DEFAULT, vis.DEFAULT / vis.MODEL)
        self.assertTrue(results['section']['wallVisibleAtWitness'])
        for view in ('section', 'F1', 'F2'):
            self.assertEqual(results[view]['missing'], 0, view)
            self.assertEqual(results[view]['unexpected'], 0, view)

    def test_archived_failure(self):
        old = vis.DEFAULT / 'History/Before-section-fix'
        with fitz.open(old / 'S015-C1-Boards.pdf') as boards, fitz.open(old / 'S015-C1-Technical.pdf') as tech:
            for view, count in [('section', 523220), ('F1', 368921), ('F2', 0)]:
                page = boards[1] if view == 'section' else tech[5]
                image = vis.embedded(page, view)
                hit = np.any(image[:, :, :3] > 0, axis=2)
                result = vis.assess(vis.DEFAULT / vis.MODEL, view, hit)
                self.assertEqual(result['missing'], count, view)
                if count:
                    with self.assertRaisesRegex(RuntimeError, 'differs from full model'):
                        vis.require(result)
                else:
                    vis.require(result)

    def test_far_context_survives_bounds_and_crop(self):
        # A tiny triangle beyond the former -46 ft and even the older -55 ft.
        for view, x in [('section', 20.), ('F1', 20.), ('F2', -20.)]:
            mesh = np.array([[[x,18.,-58.], [x+1,19.,-57.], [x,19.,-60.]]])
            def crop(q, planes):
                self.assertEqual([p for p in planes if p[0] == 2],
                                 [(2, vis.VIEWS[view][2], -1)])
                return q
            np.testing.assert_equal(vis.section_mesh(mesh, 'Context / test', view, crop), mesh)


if __name__ == '__main__':
    unittest.main()
