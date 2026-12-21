#if canImport(React)
import Foundation
import React

@objc(HealthMaxxLiveActivity)
class HealthMaxxLiveActivity: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc(sync:auth:resolver:rejecter:)
  func sync(_ snapshot: String, auth: String, resolver resolve: @escaping RCTPromiseResolveBlock,
            rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 17.0, *) else { resolve("unsupported"); return }
    Task {
      do { resolve(try await WorkoutActivityEngine.shared.sync(snapshotJSON: snapshot, authJSON: auth)) }
      catch { reject("LIVE_ACTIVITY_ERROR", "Could not start the workout Live Activity.", error) }
    }
  }

  @objc(readState:rejecter:)
  func readState(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 17.0, *) else { resolve([:]); return }
    Task { resolve(await WorkoutActivityEngine.shared.readState()) }
  }

  @objc(stop:resolver:rejecter:)
  func stop(_ cancelNotification: Bool, resolver resolve: @escaping RCTPromiseResolveBlock,
            rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 17.0, *) else { resolve(nil); return }
    Task { await WorkoutActivityEngine.shared.stop(cancelNotification: cancelNotification); resolve(nil) }
  }
}
#endif
