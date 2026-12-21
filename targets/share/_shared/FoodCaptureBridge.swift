#if canImport(React)
import Foundation
import React

@objc(HealthMaxxFoodCapture)
class HealthMaxxFoodCapture: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc(status:rejecter:)
  func status(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    do {
      let defaults = UserDefaults.standard
      let auth = try FoodCaptureStore.credential()
      // Keychain may survive reinstall while UserDefaults does not. Keep the grant's device ID
      // so later logout revokes the actual credential rather than an unrelated new identifier.
      let deviceId = auth?.deviceId ?? defaults.string(forKey: "healthmaxx.food.device") ?? UUID().uuidString
      defaults.set(deviceId, forKey: "healthmaxx.food.device")
      resolve(["deviceId": deviceId, "userId": auth?.userId ?? "", "expiresAt": auth?.expiresAt ?? 0,
        "pending": try auth.map { try FoodCaptureStore.drafts(for: $0.userId).count } ?? 0])
    } catch { reject("CAPTURE_UNAVAILABLE", error.localizedDescription, nil) }
  }
  @objc(configure:resolver:rejecter:)
  func configure(_ json: String, resolver resolve: @escaping RCTPromiseResolveBlock,
                 rejecter reject: @escaping RCTPromiseRejectBlock) {
    do {
      try FoodCaptureStore.configure(JSONDecoder().decode(FoodCaptureCredential.self, from: Data(json.utf8)))
      resolve(nil)
    } catch { reject("CAPTURE_UNAVAILABLE", error.localizedDescription, nil) }
  }
  @objc(clear:rejecter:)
  func clear(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    do { try FoodCaptureStore.clearCredential(); resolve(nil) }
    catch { reject("CAPTURE_UNAVAILABLE", error.localizedDescription, nil) }
  }
  @objc(flush:resolver:rejecter:)
  func flush(_ userId: String, resolver resolve: @escaping RCTPromiseResolveBlock,
             rejecter reject: @escaping RCTPromiseRejectBlock) {
    Task {
      do {
        guard try FoodCaptureStore.credential()?.userId == userId else { resolve(["pending": 0]); return }
        var message: String? = nil
        // Bound each flush; another foreground tick picks up remaining imports.
        for draft in try FoodCaptureStore.drafts(for: userId).prefix(3) {
          guard try FoodCaptureStore.credential()?.userId == userId else { break }
          do { try await FoodCaptureStore.upload(draft) }
          catch { message = error.localizedDescription; break }
        }
        resolve(["pending": try FoodCaptureStore.drafts(for: userId).count, "message": message ?? ""])
      } catch { reject("CAPTURE_UNAVAILABLE", error.localizedDescription, nil) }
    }
  }
}
#endif
