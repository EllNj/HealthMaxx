#if canImport(React)
import AppIntents
import Foundation
import UIKit
import UniformTypeIdentifiers

@MainActor private func openFoodInbox() async {
  await UIApplication.shared.open(URL(string: "healthmaxx://food")!)
}

@available(iOS 17.0, *)
struct LogFoodInHealthMaxx: AppIntent {
  static var title: LocalizedStringResource = "Log food in HealthMaxx"
  static var description = IntentDescription("Describe a meal and save it for nutrition analysis and review.")
  static var openAppWhenRun = true
  @Parameter(title: "Food", requestValueDialog: "What did you eat?") var food: String
  static var parameterSummary: some ParameterSummary { Summary("Log \(\.$food)") }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let draft = try FoodCaptureStore.save(description: food, jpeg: nil)
    await openFoodInbox()
    do {
      try await FoodCaptureStore.upload(draft)
      return .result(dialog: "Saved for analysis. Review the nutrition in HealthMaxx before it counts toward your totals.")
    } catch {
      return .result(dialog: "Saved on this iPhone. HealthMaxx will retry sending it when connected.")
    }
  }
}

@available(iOS 18.0, *)
struct SendFoodPhotoToHealthMaxx: AppIntent {
  static var title: LocalizedStringResource = "Send food photo to HealthMaxx"
  static var description = IntentDescription("Use after Take Photo or Select Photos in Shortcuts. Nutrition waits for your review.")
  static var openAppWhenRun = true
  @Parameter(title: "Photo", supportedContentTypes: [.image]) var photo: IntentFile
  @Parameter(title: "Portion note") var note: String?
  static var parameterSummary: some ParameterSummary { Summary("Send \(\.$photo) to HealthMaxx") }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let jpeg: Data
    if let fileURL = photo.fileURL {
      let scoped = fileURL.startAccessingSecurityScopedResource()
      defer { if scoped { fileURL.stopAccessingSecurityScopedResource() } }
      jpeg = try FoodCaptureStore.jpeg(from: fileURL)
    }
    else { jpeg = try FoodCaptureStore.jpeg(from: photo.data) }
    let draft = try FoodCaptureStore.save(description: note ?? "", jpeg: jpeg)
    await openFoodInbox()
    do {
      try await FoodCaptureStore.upload(draft)
      return .result(dialog: "Photo saved for analysis. Check the result in HealthMaxx.")
    } catch {
      return .result(dialog: "Photo saved on this iPhone. HealthMaxx will retry sending it when connected.")
    }
  }
}

@available(iOS 17.0, *)
struct PhotographFoodInHealthMaxx: AppIntent {
  static var title: LocalizedStringResource = "Photograph food in HealthMaxx"
  static var openAppWhenRun = true
  @MainActor func perform() async throws -> some IntentResult {
    await UIApplication.shared.open(URL(string: "healthmaxx://food/capture?camera=1&cameraRequest=\(UUID().uuidString)")!)
    return .result()
  }
}

@available(iOS 17.0, *)
struct ReviewFoodInHealthMaxx: AppIntent {
  static var title: LocalizedStringResource = "Review food in HealthMaxx"
  static var openAppWhenRun = true
  @MainActor func perform() async throws -> some IntentResult {
    await UIApplication.shared.open(URL(string: "healthmaxx://food")!)
    return .result()
  }
}

@available(iOS 17.0, *)
struct HealthMaxxFoodShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: LogFoodInHealthMaxx(), phrases: ["Log food in \(.applicationName)", "Log a meal in \(.applicationName)"],
      shortTitle: "Log food", systemImageName: "fork.knife")
    AppShortcut(intent: PhotographFoodInHealthMaxx(), phrases: ["Photograph food in \(.applicationName)", "Take a food photo in \(.applicationName)"],
      shortTitle: "Photograph food", systemImageName: "camera")
    AppShortcut(intent: ReviewFoodInHealthMaxx(), phrases: ["Review food in \(.applicationName)"],
      shortTitle: "Review food", systemImageName: "checkmark.circle")
  }
}
#endif
