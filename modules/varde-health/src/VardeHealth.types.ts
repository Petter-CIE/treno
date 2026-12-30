/** Kinds of activity both Health Connect and Apple Health know. */
export type HealthActivity = 'strength' | 'calisthenics' | 'hiit' | 'running' | 'walking' | 'cycling' | 'rowing' | 'stretching';

export interface HealthWorkout {
  /** our log id – writing the same id again does not create a duplicate */
  id: string;
  title: string;
  activity: HealthActivity;
  /** ms since 1970 */
  start: number;
  end: number;
  distanceKm?: number;
}

/** 'install': Health Connect is missing or too old (Android 9–13). */
export type HealthAvailability = 'yes' | 'install' | 'no';
