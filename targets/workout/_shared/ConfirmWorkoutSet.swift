import AppIntents

@available(iOS 17.0, *)
struct ConfirmWorkoutSetIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Log suggested workout set"
  static var openAppWhenRun = false
  static var isDiscoverable = false

  @Parameter(title: "Workout") var sessionID: String
  @Parameter(title: "Set") var actionID: String

  init() {}
  init(sessionID: String, actionID: String) {
    self.sessionID = sessionID
    self.actionID = actionID
  }

  func perform() async throws -> some IntentResult {
    #if canImport(React)
    await WorkoutActivityEngine.shared.confirm(sessionID: sessionID, actionID: actionID)
    #endif
    return .result()
  }
}
