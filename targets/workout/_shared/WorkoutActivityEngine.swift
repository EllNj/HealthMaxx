#if canImport(React)
import ActivityKit
import Foundation
import Security
import UserNotifications

@available(iOS 17.0, *)
actor WorkoutActivityEngine {
  static let shared = WorkoutActivityEngine()
  private let storageKey = "healthmaxx.workout.live.snapshot"
  private let authService = "healthmaxx.workout.live.auth"
  private var saving = false

  private struct Stored: Codable {
    var workout: WorkoutSnapshot
    var confirmed: Set<String>
    var message: String?
  }
  private struct SaveError: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
  }
  private var stored: Stored? {
    get {
      guard let data = UserDefaults.standard.data(forKey: storageKey) else { return nil }
      return try? JSONDecoder().decode(Stored.self, from: data)
    }
    set {
      if let value = newValue, let data = try? JSONEncoder().encode(value) {
        UserDefaults.standard.set(data, forKey: storageKey)
      } else { UserDefaults.standard.removeObject(forKey: storageKey) }
    }
  }

  private func authQuery() -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword,
     kSecAttrService as String: authService, kSecAttrAccount as String: "current-user"]
  }
  private func saveAuth(_ auth: WorkoutAuth) throws {
    let data = try JSONEncoder().encode(auth)
    let changes: [String: Any] = [kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    let status = SecItemUpdate(authQuery() as CFDictionary, changes as CFDictionary)
    if status == errSecItemNotFound {
      var item = authQuery()
      changes.forEach { item[$0] = $1 }
      guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
        throw SaveError("Could not enable secure set logging.")
      }
    } else if status != errSecSuccess { throw SaveError("Could not update secure set logging.") }
  }
  private func loadAuth() -> WorkoutAuth? {
    var query = authQuery()
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
          let data = result as? Data else { return nil }
    return try? JSONDecoder().decode(WorkoutAuth.self, from: data)
  }

  func sync(snapshotJSON: String, authJSON: String) async throws -> String {
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "disabled" }
    var incoming = try JSONDecoder().decode(WorkoutSnapshot.self, from: Data(snapshotJSON.utf8))
    let auth = try JSONDecoder().decode(WorkoutAuth.self, from: Data(authJSON.utf8))
    guard incoming.userId == auth.userId,
          let url = URL(string: auth.url), url.scheme == "https", url.host != nil else {
      throw SaveError("Sign in again to enable Live Activities.")
    }
    try saveAuth(auth)
    if saving { return "saving" }
    let previous = stored
    if let previous, previous.workout.sessionId != incoming.sessionId {
      await endActivities()
    }
    let sameWorkout = previous?.workout.sessionId == incoming.sessionId && previous?.workout.userId == incoming.userId
    // Once JS has observed a saved set it disappears from incoming suggestions.
    // Drop its acknowledgement so a deliberate later removal can make it available again.
    let incomingKeys = Set(incoming.sets.map { $0.key })
    let confirmed = sameWorkout ? previous!.confirmed.intersection(incomingKeys) : []
    let existing = sameWorkout ? previous!.workout.sets : []
    incoming.sets = incoming.sets.filter { !confirmed.contains($0.key) }.map { suggestion in
      var suggestion = suggestion
      suggestion.recordId = existing.first(where: { $0.key == suggestion.key })?.recordId ?? UUID().uuidString
      return suggestion
    }
    // A confirmation made from the Lock Screen can be newer than JS's timer snapshot.
    if sameWorkout, let previous, previous.workout.restUpdatedAt > incoming.restUpdatedAt {
      incoming.restEndsAt = previous.workout.restEndsAt
      incoming.restUpdatedAt = previous.workout.restUpdatedAt
      incoming.notificationId = previous.workout.notificationId
    }
    stored = Stored(workout: incoming, confirmed: confirmed, message: nil)
    try await render(canStart: true)
    return "active"
  }

  private func render(canStart: Bool = false) async throws {
    guard let current = stored else { return }
    let next = current.workout.sets.first
    let state = WorkoutActivityAttributes.ContentState(
      exerciseName: next?.exerciseName ?? "Planned sets complete",
      setLabel: next?.setLabel ?? "Finish your workout in HealthMaxx",
      targetLabel: next?.targetLabel ?? "",
      actionID: next?.recordId ?? "",
      canLog: next?.reps != nil && next?.weightKg != nil && !saving,
      restEndsAt: current.workout.restEndsAt.map { Date(timeIntervalSince1970: $0 / 1000) },
      message: current.message
    )
    let content = ActivityContent(state: state, staleDate: nil)
    if let activity = Activity<WorkoutActivityAttributes>.activities.first(where: { $0.attributes.sessionID == current.workout.sessionId }) {
      await activity.update(content)
    } else if canStart {
      _ = try Activity.request(attributes: WorkoutActivityAttributes(
        sessionID: current.workout.sessionId, workoutName: current.workout.workoutName),
        content: content, pushType: nil)
    }
  }

  func confirm(sessionID: String, actionID: String) async {
    guard !saving, var current = stored, current.workout.sessionId == sessionID,
          let next = current.workout.sets.first, next.recordId == actionID,
          let reps = next.reps, reps > 0, let weight = next.weightKg,
          weight.isFinite, weight >= 0 else { return }
    saving = true
    current.message = "Saving set…"
    stored = current
    try? await render()
    do {
      guard let auth = loadAuth(), auth.userId == current.workout.userId,
            auth.expiresAt > Date().timeIntervalSince1970 + 15 else {
        throw SaveError("Open HealthMaxx to reconnect, then retry.")
      }
      let sessionPath = "/rest/v1/workout_sessions?id=eq.\(sessionID)&user_id=eq.\(auth.userId)&ended_at=is.null&select=id"
      let sessionData = try await request(auth, path: sessionPath, method: "GET")
      guard let sessions = try JSONSerialization.jsonObject(with: sessionData) as? [[String: Any]], !sessions.isEmpty else {
        throw SaveError("This workout has ended. Open HealthMaxx.")
      }
      let body: [String: Any] = ["id": actionID, "session_id": sessionID,
        "exercise_id": next.exerciseId, "set_number": next.setNumber,
        "reps": reps, "weight_kg": weight, "is_warmup": false]
      // Stable record ID + ignore-duplicates makes uncertain-response retries idempotent.
      _ = try await request(auth, path: "/rest/v1/workout_sets?on_conflict=id", method: "POST", body: body)
      guard stored?.workout.sessionId == sessionID else { saving = false; return }
      current.confirmed.insert(next.key)
      current.workout.sets.removeFirst()
      current.workout.restUpdatedAt = Date().timeIntervalSince1970 * 1000
      current.workout.restEndsAt = next.restSeconds > 0 ? current.workout.restUpdatedAt + Double(next.restSeconds * 1000) : nil
      if let notificationId = current.workout.notificationId {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [notificationId])
      }
      current.workout.notificationId = nil
      if next.restSeconds > 0 {
        let content = UNMutableNotificationContent()
        content.title = "Rest complete"
        if let upcoming = current.workout.sets.first {
          content.body = "\(upcoming.exerciseName) · \(upcoming.setLabel) · \(upcoming.targetLabel)"
        } else { content.body = "All planned sets complete. Finish your workout when ready." }
        content.sound = .default
        let identifier = UUID().uuidString
        current.workout.notificationId = identifier
        let notification = UNNotificationRequest(identifier: identifier, content: content,
          trigger: UNTimeIntervalNotificationTrigger(timeInterval: Double(next.restSeconds), repeats: false))
        try? await UNUserNotificationCenter.current().add(notification)
      }
      current.message = "Set saved"
      stored = current
    } catch {
      guard var latest = stored, latest.workout.sessionId == sessionID else { saving = false; return }
      latest.message = (error as? SaveError)?.errorDescription ?? "Couldn't save. Tap Log to retry."
      stored = latest
    }
    saving = false
    try? await render()
  }

  private func request(_ auth: WorkoutAuth, path: String, method: String, body: [String: Any]? = nil) async throws -> Data {
    guard let url = URL(string: auth.url + path) else { throw SaveError("Open HealthMaxx to reconnect.") }
    var request = URLRequest(url: url, timeoutInterval: 12)
    request.httpMethod = method
    request.setValue("Bearer \(auth.accessToken)", forHTTPHeaderField: "Authorization")
    request.setValue(auth.anonKey, forHTTPHeaderField: "apikey")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("resolution=ignore-duplicates,return=minimal", forHTTPHeaderField: "Prefer")
    if let body { request.httpBody = try JSONSerialization.data(withJSONObject: body) }
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let response = response as? HTTPURLResponse else { throw SaveError("Couldn't connect. Tap Log to retry.") }
    if [401, 403].contains(response.statusCode) { throw SaveError("Open HealthMaxx to reconnect, then retry.") }
    guard (200..<300).contains(response.statusCode) else { throw SaveError("Couldn't save. Tap Log to retry.") }
    return data
  }

  func readState() -> [String: Any] {
    guard let current = stored else { return [:] }
    return ["sessionId": current.workout.sessionId, "userId": current.workout.userId,
      "endsAt": current.workout.restEndsAt.map { $0 as Any } ?? NSNull(),
      "updatedAt": current.workout.restUpdatedAt,
      "notificationId": current.workout.notificationId ?? "",
      "nextSetLabel": current.workout.sets.first.map { "\($0.exerciseName) · \($0.setLabel) · \($0.targetLabel)" }
        ?? "All planned sets complete. Finish your workout when ready."]
  }

  private func endActivities() async {
    for activity in Activity<WorkoutActivityAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
  func stop(cancelNotification: Bool) async {
    if cancelNotification, let id = stored?.workout.notificationId {
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }
    stored = nil
    SecItemDelete(authQuery() as CFDictionary)
    await endActivities()
  }
}
#endif
