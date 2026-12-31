import type { Equipment, Exercise } from './types';

export type ProgramExercise = {
  name: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  rest: number;
  notes?: string;
};
export type StarterProgram = {
  id: string;
  name: string;
  summary: string;
  level: 'Beginner' | 'Intermediate';
  equipment: Equipment[];
  days: { name: string; exercises: ProgramExercise[] }[];
};
const lift = (name: string, sets = 3, repsMin = 8, repsMax = 12, rest = 120): ProgramExercise => ({
  name,
  sets,
  repsMin,
  repsMax,
  rest,
});

/** Original, editable examples. No third-party commercial program content is bundled. */
export const STARTER_PROGRAMS: StarterProgram[] = [
  {
    id: 'foundation-2',
    name: 'Two-day foundation',
    level: 'Beginner',
    equipment: ['dumbbell', 'machine', 'cable'],
    summary:
      'Two full-body sessions. Learn the movements, leave a few reps in reserve, and build consistency.',
    days: [
      {
        name: 'Full body A',
        exercises: [
          lift('Goblet Squat (Dumbbell)', 2),
          lift('Chest Press (Machine)', 2),
          lift('Lat Pulldown (Cable)', 2),
          lift('Romanian Deadlift (Dumbbell)', 2),
          lift('Bicep Curl (Dumbbell)', 2, 10, 15, 60),
        ],
      },
      {
        name: 'Full body B',
        exercises: [
          lift('Leg Press (Machine)', 2),
          lift('Bench Press (Dumbbell)', 2),
          lift('Seated Row (Cable)', 2),
          lift('Leg Curl (Machine)', 2),
          lift('Lateral Raise (Dumbbell)', 2, 12, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full-body builder',
    level: 'Beginner',
    equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    summary: 'Three sessions with a rest day between them. Add reps before adding load.',
    days: [
      {
        name: 'Full body A',
        exercises: [
          lift('Squat (Barbell)', 3, 6, 10, 150),
          lift('Bench Press (Barbell)', 3, 6, 10, 150),
          lift('Seated Row (Cable)'),
          lift('Leg Curl (Machine)', 2),
          lift('Lateral Raise (Dumbbell)', 2, 12, 15, 60),
        ],
      },
      {
        name: 'Full body B',
        exercises: [
          lift('Romanian Deadlift (Barbell)', 3, 6, 10, 150),
          lift('Overhead Press (Dumbbell)'),
          lift('Lat Pulldown (Cable)'),
          lift('Lunges (Dumbbell)', 2),
          lift('Bicep Curl (Dumbbell)', 2, 10, 15, 60),
        ],
      },
      {
        name: 'Full body C',
        exercises: [
          lift('Leg Press (Machine)'),
          lift('Incline Bench Press (Dumbbell)'),
          lift('Bent Over Row (Dumbbell)'),
          lift('Leg Curl (Machine)', 2),
          lift('Tricep Pushdown (Cable)', 2, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'dumbbell-3',
    name: 'Dumbbell essentials',
    level: 'Beginner',
    equipment: ['dumbbell', 'bodyweight'],
    summary:
      'A dumbbell-focused option for a simple home setup. Requires a stable bench for pressing and rows.',
    days: [
      {
        name: 'Dumbbells A',
        exercises: [
          lift('Goblet Squat (Dumbbell)'),
          lift('Bench Press (Dumbbell)'),
          lift('Single Arm Row (Dumbbell)'),
          lift('Romanian Deadlift (Dumbbell)', 2),
          lift('Hammer Curl (Dumbbell)', 2, 10, 15, 60),
        ],
      },
      {
        name: 'Dumbbells B',
        exercises: [
          lift('Lunges (Dumbbell)'),
          lift('Overhead Press (Dumbbell)'),
          lift('Bent Over Row (Dumbbell)'),
          lift('Push Up', 2),
          lift('Lateral Raise (Dumbbell)', 2, 12, 15, 60),
        ],
      },
      {
        name: 'Dumbbells C',
        exercises: [
          lift('Bulgarian Split Squat (Dumbbell)', 2),
          lift('Bench Press (Dumbbell)'),
          lift('Single Arm Row (Dumbbell)'),
          lift('Romanian Deadlift (Dumbbell)'),
          lift('Bicep Curl (Dumbbell)', 2, 10, 15, 60),
        ],
      },
    ],
  },
  {
    id: 'upper-lower-4',
    name: 'Upper / lower builder',
    level: 'Intermediate',
    equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    summary:
      'Four sessions split across upper and lower body. Keep at least one rest day between repeating a session.',
    days: [
      {
        name: 'Upper A',
        exercises: [
          lift('Bench Press (Barbell)', 3, 5, 8, 180),
          lift('Bent Over Row (Barbell)'),
          lift('Overhead Press (Dumbbell)', 2),
          lift('Lat Pulldown (Cable)'),
          lift('Tricep Pushdown (Cable)', 2, 10, 15, 60),
        ],
      },
      {
        name: 'Lower A',
        exercises: [
          lift('Squat (Barbell)', 3, 5, 8, 180),
          lift('Romanian Deadlift (Barbell)'),
          lift('Leg Curl (Machine)'),
          lift('Calf Raise (Standing)', 3, 10, 15, 90),
        ],
      },
      {
        name: 'Upper B',
        exercises: [
          lift('Incline Bench Press (Dumbbell)'),
          lift('Seated Row (Cable)'),
          lift('Lat Pulldown (Cable)'),
          lift('Lateral Raise (Dumbbell)', 3, 12, 15, 60),
          lift('Bicep Curl (Dumbbell)', 2, 10, 15, 60),
        ],
      },
      {
        name: 'Lower B',
        exercises: [
          lift('Leg Press (Machine)'),
          lift('Bulgarian Split Squat (Dumbbell)', 2),
          lift('Seated Leg Curl (Machine)'),
          lift('Calf Raise (Seated)', 3, 10, 15, 90),
        ],
      },
    ],
  },
];

export function resolveProgram(program: StarterProgram, exercises: Exercise[]) {
  const byName = new Map(exercises.map((exercise) => [exercise.name.toLowerCase(), exercise]));
  const missing = [
    ...new Set(program.days.flatMap((day) => day.exercises.map((lift) => lift.name))),
  ].filter((name) => !byName.has(name.toLowerCase()));
  return {
    missing,
    days: program.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map((lift) => ({
        exercise_id: byName.get(lift.name.toLowerCase())?.id,
        target_sets: lift.sets,
        reps_min: lift.repsMin,
        reps_max: lift.repsMax,
        rest_seconds: lift.rest,
        notes:
          lift.notes ??
          'Use a load you can control. Add reps within the range before increasing the weight.',
      })),
    })),
  };
}
