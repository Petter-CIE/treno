import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { HealthAvailability, HealthWorkout } from './VardeHealth.types';

declare class VardeHealthModule extends NativeModule {
  availability(): Promise<HealthAvailability>;
  /** may we save workouts? */
  granted(): Promise<boolean>;
  /** shows the system permission screen; resolves to granted() */
  request(): Promise<boolean>;
  /** false = no permission; rejects on other errors */
  write(workout: HealthWorkout): Promise<boolean>;
  /** removes a workout written by us */
  remove(id: string): Promise<boolean>;
  /** opens Health Connect / Apple Health */
  open(): Promise<void>;
}

/** null on web and in Expo Go. */
export default requireOptionalNativeModule<VardeHealthModule>('VardeHealth');
