"""Provisional 2D posture checks, not complete sports-technique grading."""

import math


EXERCISES = ('volleyball_ready', 'volleyball_forearm', 'basketball_chest')


def angle(first, middle, last):
    before = [first[index] - middle[index] for index in (0, 1)]
    after = [last[index] - middle[index] for index in (0, 1)]
    denominator = math.hypot(*before) * math.hypot(*after)
    if denominator < 1e-6:
        return None
    cosine = sum(before[index] * after[index] for index in (0, 1)) / denominator
    return math.degrees(math.acos(max(-1., min(1., cosine))))


def assess(points, exercise, phase='prepare'):
    if exercise not in EXERCISES:
        raise ValueError('Unknown exercise')
    if phase not in {'prepare', 'extend'}:
        raise ValueError('Unknown phase')
    required = (5, 6, 11, 12, 13, 14, 15, 16) if exercise == 'volleyball_ready' else (5, 6, 7, 8, 9, 10, 11, 12)
    insufficient = {'status': 'insufficient', 'checks': [], 'scope': 'visible_posture_only'}
    if len(points) != 17:
        return insufficient
    if any(len(point) != 3 or not all(math.isfinite(value) for value in point) for point in points):
        return insufficient
    if any(points[index][2] < .5 for index in required):
        return insufficient
    shoulder_width = abs(points[5][0] - points[6][0])
    torso_length = abs((points[11][1] + points[12][1] - points[5][1] - points[6][1]) / 2)
    if shoulder_width < 20 or torso_length < 20:
        return insufficient
    checks = []
    def check(name, passed, value):
        checks.append({'name': name, 'matches': bool(passed), 'value': round(value, 2)})
    if exercise == 'volleyball_ready':
        knees = [angle(points[hip], points[knee], points[ankle])
                 for hip, knee, ankle in ((11, 13, 15), (12, 14, 16))]
        if None in knees:
            return insufficient
        stance = abs(points[15][0] - points[16][0]) / shoulder_width
        check('stance_width', .8 <= stance <= 1.8, stance)
        check('left_knee_flexion', 90 <= knees[0] <= 150, knees[0])
        check('right_knee_flexion', 90 <= knees[1] <= 150, knees[1])
    else:
        elbows = [angle(points[shoulder], points[elbow], points[wrist])
                  for shoulder, elbow, wrist in ((5, 7, 9), (6, 8, 10))]
        if None in elbows:
            return insufficient
        wrist_gap = math.dist(points[9][:2], points[10][:2]) / shoulder_width
        wrist_level = ((points[9][1] + points[10][1] - points[5][1] - points[6][1]) / 2) / torso_length
        if exercise == 'volleyball_forearm':
            check('left_elbow_extended', elbows[0] >= 155, elbows[0])
            check('right_elbow_extended', elbows[1] >= 155, elbows[1])
            check('wrists_together', wrist_gap <= .55, wrist_gap)
            check('platform_below_shoulders', .2 <= wrist_level <= 1.4, wrist_level)
        else:
            limits = (45, 130) if phase == 'prepare' else (150, 180)
            check('left_elbow_phase', limits[0] <= elbows[0] <= limits[1], elbows[0])
            check('right_elbow_phase', limits[0] <= elbows[1] <= limits[1], elbows[1])
            check('hands_near_chest_height', -.25 <= wrist_level <= .75, wrist_level)
    return {'status': 'posture_matches_prototype' if all(item['matches'] for item in checks) else 'needs_adjustment',
            'scope': 'visible_posture_only', 'exercise': exercise, 'phase': phase, 'checks': checks}


class StableAssessment:
    def __init__(self, hold_seconds=.5, maximum_gap=.35):
        self.hold_seconds = hold_seconds
        self.maximum_gap = maximum_gap
        self.previous_time = None
        self.pending = None
        self.since = None

    def reset(self):
        self.previous_time = self.pending = self.since = None

    def update(self, assessment, timestamp):
        if not math.isfinite(timestamp) or (self.previous_time is not None and timestamp <= self.previous_time):
            raise ValueError('Strictly increasing finite timestamps required')
        if self.previous_time is not None and timestamp - self.previous_time > self.maximum_gap:
            self.pending = self.since = None
        self.previous_time = timestamp
        if assessment['status'] == 'insufficient':
            self.pending = self.since = None
            return {**assessment, 'confirmed': False}
        signature = (assessment['status'], assessment.get('exercise'), assessment.get('phase'),
                     tuple(item['name'] for item in assessment['checks'] if not item['matches']))
        if signature != self.pending:
            self.pending, self.since = signature, timestamp
        return {**assessment, 'confirmed': timestamp - self.since >= self.hold_seconds - 1e-6}
