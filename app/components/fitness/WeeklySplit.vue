<script setup lang="ts">
import type { StrengthExercise } from '~/types/database.types'

interface RoutineExercise {
  display: string
  canonical: StrengthExercise
  detail: string
  isApproximate?: boolean
}

interface RoutineDay {
  day: string
  label: string
  target?: string
  exercises?: RoutineExercise[]
  note?: string
}

const schedule: RoutineDay[] = [
  {
    day: 'Monday',
    label: 'Pull A (Width & Thickness)',
    target: 'Lats, Mid-Back, Rear Delts (save biceps for Tuesday)',
    exercises: [
      { display: 'NG Lat Pulldown (Wide Grip)', canonical: 'NG Lat Pulldown', detail: '4×8–10' },
      { display: 'NG Chest-Supported Row', canonical: 'NG Chest-Supported Row', detail: '3×8–10' },
      { display: 'NG Seated Row', canonical: 'NG Seated Row', detail: '3×10–12' },
      { display: 'NG High Row', canonical: 'NG High Row', detail: '3×10–12' },
      { display: 'NG Reverse Pec Deck', canonical: 'NG Reverse Pec Deck', detail: '4×12–15' },
    ],
  },
  {
    day: 'Tuesday',
    label: 'Arms A (Machine & Core)',
    target: 'Biceps, Triceps, Forearms & Upper Abs (keep 1–2 RIR)',
    exercises: [
      {
        display: 'NG Preacher Curl Machine',
        canonical: 'NG Preacher Curl Machine',
        detail: '3×10–12',
      },
      { display: 'NG Triceps Pushdown', canonical: 'NG Triceps Pushdown', detail: '3×10–12' },
      { display: 'NG Biceps Curl', canonical: 'NG Biceps Curl', detail: '3×12–15' },
      { display: 'NG Triceps Extension', canonical: 'NG Triceps Extension', detail: '3×12–15' },
      { display: 'Hammer Curls', canonical: 'Hammer Curl', detail: '3×10–12' },
      { display: 'NG Ab Crunch', canonical: 'NG Ab Crunch', detail: '3×12–15' },
    ],
  },
  {
    day: 'Wednesday',
    label: 'Push B (Upper Chest & Side Delts)',
    target: 'Upper/Mid Chest, Side Delts & Abs (light triceps load)',
    exercises: [
      { display: 'NG Incline Chest Press', canonical: 'NG Incline Chest Press', detail: '4×8–10' },
      { display: 'Incline Cable Fly', canonical: 'Incline Cable Fly', detail: '3×12–15' },
      { display: 'NG Pec Deck Fly', canonical: 'NG Pec Deck Fly', detail: '3×12–15' },
      { display: 'NG Lateral Raise', canonical: 'NG Lateral Raise', detail: '4×12–15' },
      { display: 'NG Ab Machine', canonical: 'NG Ab Machine', detail: '3×12–15' },
    ],
  },
  {
    day: 'Thursday',
    label: 'Pull B (Detail, Traps & Lower Back)',
    target: 'Lower Lats, Traps, Rear Delts & Lower Back',
    exercises: [
      { display: 'NG Assisted Pull-Up', canonical: 'NG Assisted Pull-Up', detail: '4×8–10' },
      { display: 'NG Low Row', canonical: 'NG Low Row', detail: '3×10–12' },
      { display: 'NG Shrug Machine', canonical: 'NG Shrug Machine', detail: '3×12–15' },
      { display: 'Face Pull', canonical: 'Face Pull', detail: '3×12–15' },
      { display: 'NG Back Extension', canonical: 'NG Back Extension', detail: '3×12–15' },
    ],
  },
  {
    day: 'Friday',
    label: 'Arms B (Volume & Core)',
    target: 'Biceps & Triceps Long Head, Forearms & Obliques',
    exercises: [
      { display: 'Incline Dumbbell Curls', canonical: 'Incline DB Curl', detail: '3×10–12' },
      {
        display: 'Cable Overhead Triceps Extension',
        canonical: 'Cable Overhead Triceps Extension',
        detail: '3×12–15',
      },
      { display: 'EZ-Bar Curls', canonical: 'EZ-Bar Curl', detail: '3×10–12' },
      { display: 'Skull Crushers', canonical: 'Skull Crusher', detail: '3×10–12' },
      { display: 'Wrist Curls', canonical: 'Wrist Curl', detail: '3×15–20' },
      { display: 'NG Torso Rotation', canonical: 'NG Torso Rotation', detail: '3×12–15/side' },
    ],
  },
  {
    day: 'Saturday',
    label: 'Rest',
    note: 'Complete recovery.',
  },
  {
    day: 'Sunday',
    label: 'Push A (Power/Size)',
    target: 'Mid/Lower Chest, Front & Side Delts, Heavy Triceps',
    exercises: [
      { display: 'NG Chest Press', canonical: 'NG Chest Press', detail: '4×6–8' },
      { display: 'NG Shoulder Press', canonical: 'NG Shoulder Press', detail: '3×8–10' },
      { display: 'NG Decline Chest Press', canonical: 'NG Decline Chest Press', detail: '3×10–12' },
      { display: 'Cable Lateral Raises', canonical: 'Cable Lateral Raise', detail: '4×12–15' },
      { display: 'NG Triceps Dip', canonical: 'NG Triceps Dip', detail: '3×8–10' },
    ],
  },
]

const hasApproximate = schedule.some((day) => day.exercises?.some((ex) => ex.isApproximate))
</script>

<template>
  <div class="card">
    <h2
      class="border-rounded-full w-max px-3 py-2 flex items-center gap-2 font-bold font-head text-base"
    >
      <div class="i-tabler:calendar-week" />
      Weekly Split
    </h2>

    <div class="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
      <div
        v-for="day in schedule"
        :key="day.day"
        class="rounded-xl bg-white/30 dark:bg-stone-700/30 p-4 flex flex-col gap-2"
      >
        <div>
          <p class="text-xs uppercase tracking-wide opacity-90">{{ day.day }}</p>
          <p class="text-sm font-semibold">{{ day.label }}</p>
          <p v-if="day.target" class="text-xs opacity-90">{{ day.target }}</p>
        </div>

        <p v-if="day.note" class="text-xs opacity-90 italic mt-1">{{ day.note }}</p>

        <ul v-if="day.exercises" class="flex flex-col gap-1 mt-1">
          <li v-for="ex in day.exercises" :key="ex.display">
            <StrengthForm :preset-exercise="ex.canonical">
              <button
                type="button"
                class="w-full text-left text-sm rounded-md px-2 py-1.5 -mx-2 hover:bg-purple-400/20 dark:hover:bg-purple-500/20 transition-colors flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                <span class="truncate">
                  {{ ex.display }}
                  <span
                    v-if="ex.isApproximate"
                    class="text-stone-400"
                    title="Closest matching exercise in your library"
                    >*</span
                  >
                </span>
                <!-- <span class="text-xs opacity-90 shrink-0">{{ ex.detail }}</span> -->
              </button>
            </StrengthForm>
          </li>
        </ul>
      </div>
    </div>

    <p v-if="hasApproximate" class="text-xs opacity-90 mt-3">
      * Closest matching exercise available in your library, not an exact name match.
    </p>
  </div>
</template>