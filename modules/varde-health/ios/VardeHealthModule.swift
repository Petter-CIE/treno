import ExpoModulesCore
import HealthKit
import UIKit

struct WorkoutInput: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var activity: String = ""
  @Field var start: Double = 0
  @Field var end: Double = 0
  @Field var distanceKm: Double?
}

/// Saves finished workouts to Apple Health. Same functions as the Android module (Health Connect).
public class VardeHealthModule: Module {
  private let store = HKHealthStore()

  public func definition() -> ModuleDefinition {
    Name("VardeHealth")

    AsyncFunction("availability") { () -> String in
      HKHealthStore.isHealthDataAvailable() ? "yes" : "no"
    }

    AsyncFunction("granted") { () -> Bool in
      self.allowed(HKObjectType.workoutType())
    }

    AsyncFunction("request") { () async throws -> Bool in
      guard HKHealthStore.isHealthDataAvailable() else { return false }
      let share: Set<HKSampleType> = [
        HKObjectType.workoutType(), HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling)
      ]
      try await self.store.requestAuthorization(toShare: share, read: [])
      return self.allowed(HKObjectType.workoutType())
    }

    AsyncFunction("write") { (workout: WorkoutInput) async throws -> Bool in
      guard self.allowed(HKObjectType.workoutType()) else { return false }
      try await self.write(workout)
      return true
    }

    AsyncFunction("remove") { (id: String) async throws -> Bool in
      guard self.allowed(HKObjectType.workoutType()) else { return false }
      try await self.remove(id)
      return true
    }

    AsyncFunction("open") { () async in
      await MainActor.run {
        if let url = URL(string: "x-apple-health://") {
          UIApplication.shared.open(url)
        }
      }
    }
  }

  private func allowed(_ type: HKObjectType) -> Bool {
    HKHealthStore.isHealthDataAvailable() && store.authorizationStatus(for: type) == .sharingAuthorized
  }

  private func write(_ w: WorkoutInput) async throws {
    let start = Date(timeIntervalSince1970: w.start / 1000)
    let end = Date(timeIntervalSince1970: w.end / 1000)
    let configuration = HKWorkoutConfiguration()
    configuration.activityType = activityType(w.activity)

    let builder = HKWorkoutBuilder(healthStore: store, configuration: configuration, device: .local())
    try await builder.beginCollection(at: start)
    // the sync id makes a repeated write replace the first one
    try await builder.addMetadata([
      HKMetadataKeySyncIdentifier: syncId(w.id),
      HKMetadataKeySyncVersion: 1,
      HKMetadataKeyWorkoutBrandName: w.title
    ])
    let distanceType = HKQuantityType(w.activity == "cycling" ? .distanceCycling : .distanceWalkingRunning)
    if let km = w.distanceKm, km > 0, ["running", "walking", "cycling"].contains(w.activity), allowed(distanceType) {
      let sample = HKQuantitySample(
        type: distanceType,
        quantity: HKQuantity(unit: .meterUnit(with: .kilo), doubleValue: km),
        start: start,
        end: end,
        metadata: [HKMetadataKeySyncIdentifier: syncId(w.id), HKMetadataKeySyncVersion: 1]
      )
      try await builder.addSamples([sample])
    }
    try await builder.endCollection(at: end)
    _ = try await builder.finishWorkout()
  }

  private func remove(_ id: String) async throws {
    let predicate = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: [syncId(id)])
    let types: [HKSampleType] = [
      HKObjectType.workoutType(), HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling)
    ]
    for type in types where allowed(type) {
      _ = try await store.deleteObjects(of: type, predicate: predicate)
    }
  }

  private func syncId(_ id: String) -> String { "varde-\(id)" }

  private func activityType(_ activity: String) -> HKWorkoutActivityType {
    switch activity {
    case "strength": return .traditionalStrengthTraining
    case "calisthenics": return .functionalStrengthTraining
    case "hiit": return .highIntensityIntervalTraining
    case "running": return .running
    case "walking": return .walking
    case "cycling": return .cycling
    case "rowing": return .rowing
    case "stretching": return .flexibility
    default: return .other
    }
  }
}
