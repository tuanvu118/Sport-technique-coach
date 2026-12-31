import math
import unittest

from sportcoach.assessment import StableAssessment, angle, assess


def skeleton():
    points = [[0., 0., .95] for _ in range(17)]
    for index, xy in {5:(100,100),6:(200,100),11:(110,220),12:(190,220),
                      13:(80,270),14:(220,270),15:(100,320),16:(200,320)}.items():
        points[index][:2] = xy
    return points


class AssessmentTests(unittest.TestCase):
    def test_angles_and_degenerate_segments(self):
        self.assertAlmostEqual(angle([1,0],[0,0],[0,1]),90)
        self.assertIsNone(angle([0,0],[0,0],[0,1]))

    def test_ready_bent_knees_vs_straight(self):
        points = skeleton()
        self.assertEqual(assess(points,'volleyball_ready')['status'],'posture_matches_prototype')
        points[13][:2]=[105,270]; points[14][:2]=[195,270]
        self.assertEqual(assess(points,'volleyball_ready')['status'],'needs_adjustment')

    def test_forearm_platform(self):
        points=skeleton()
        for index, xy in {7:(120,150),8:(180,150),9:(140,200),10:(160,200)}.items():
            points[index][:2]=xy
        self.assertEqual(assess(points,'volleyball_forearm')['status'],'posture_matches_prototype')
        points[9][:2]=[80,130]
        self.assertEqual(assess(points,'volleyball_forearm')['status'],'needs_adjustment')

    def test_chest_preparation_is_not_extension(self):
        points=skeleton()
        for index, xy in {7:(80,160),8:(220,160),9:(140,130),10:(160,130)}.items():
            points[index][:2]=xy
        self.assertEqual(assess(points,'basketball_chest')['status'],'posture_matches_prototype')
        self.assertEqual(assess(points,'basketball_chest','extend')['status'],'needs_adjustment')

    def test_missing_joints_and_side_view_abstain(self):
        points=skeleton(); points[15][2]=.1
        self.assertEqual(assess(points,'volleyball_ready')['status'],'insufficient')
        points=skeleton(); points[6][0]=105
        self.assertEqual(assess(points,'volleyball_ready')['status'],'insufficient')
        points=skeleton(); points[0][0]=math.nan
        self.assertEqual(assess(points,'volleyball_ready')['status'],'insufficient')

    def test_confirmation_cannot_pool_different_errors_or_bridge_missing_pose(self):
        policy=StableAssessment()
        result=assess(skeleton(),'volleyball_ready')
        self.assertFalse(policy.update(result,0)['confirmed'])
        for timestamp in [.1,.2,.3,.4]:
            self.assertFalse(policy.update(result,timestamp)['confirmed'])
        self.assertTrue(policy.update(result,.5)['confirmed'])
        self.assertFalse(policy.update({'status':'insufficient','checks':[]},.6)['confirmed'])
        self.assertFalse(policy.update(result,.7)['confirmed'])
        self.assertFalse(policy.update(result,2)['confirmed'])
        with self.assertRaises(ValueError): policy.update(result,2)


if __name__ == '__main__':
    unittest.main()
