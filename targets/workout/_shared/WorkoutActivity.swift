import ActivityKit
import Foundation

@available(iOS 17.0, *)
struct WorkoutActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var exerciseName: String
    var setLabel: String
    var targetLabel: String
    var actionID: String
    var canLog: Bool
    var restEndsAt: Date?
    var message: String?
  }
  var sessionID: String
  var workoutName: String
}

struct SuggestedWorkoutSet: Codable {
  var key: String
  var exerciseId: String
  var exerciseName: String
  var setNumber: Int
  var reps: Int?
  var weightKg: Double?
  var setLabel: String
  var targetLabel: String
  var restSeconds: Int
  var recordId: String?
}

struct WorkoutSnapshot: Codable {
  var sessionId: String
  var userId: String
  var workoutName: String
  var startedAt: Double
  var restEndsAt: Double?
  var restUpdatedAt: Double
  var notificationId: String?
  var sets: [SuggestedWorkoutSet]
}

struct WorkoutAuth: Codable {
  var userId: String
  var accessToken: String
  var expiresAt: Double
  var url: String
  var anonKey: String
}
