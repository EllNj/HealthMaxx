import Foundation
import ImageIO
import Security
import UniformTypeIdentifiers

struct FoodCaptureFailure: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}
struct FoodCaptureCredential: Codable {
  var userId: String
  var deviceId: String
  var deviceToken: String
  var expiresAt: Double
  var url: String
  var anonKey: String
}
struct FoodCaptureDraft: Codable {
  var id: String
  var userId: String
  var date: String
  var description: String
  var hasImage: Bool
}

enum FoodCaptureStore {
  private static let group = "group.com.ellisnjie.healthmaxx"
  private static let service = "healthmaxx.food.capture"

  private static func signedPrefix() throws -> String {
    // Resolve from this signed app's own harmless item. Unsigned archives may have no build-time
    // AppIdentifierPrefix; the prefix after Sideloadly/Xcode signing is the authoritative value.
    var probe: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "healthmaxx.food.capture.prefix", kSecAttrAccount as String: "prefix",
      kSecReturnAttributes as String: true]
    var result: CFTypeRef?
    var status = SecItemCopyMatching(probe as CFDictionary, &result)
    if status == errSecItemNotFound {
      probe[kSecValueData as String] = Data([0])
      probe[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
      status = SecItemAdd(probe as CFDictionary, &result)
      if status == errSecDuplicateItem {
        probe.removeValue(forKey: kSecValueData as String)
        probe.removeValue(forKey: kSecAttrAccessible as String)
        status = SecItemCopyMatching(probe as CFDictionary, &result)
      }
    }
    guard status == errSecSuccess, let attributes = result as? [String: Any],
          let accessGroup = attributes[kSecAttrAccessGroup as String] as? String,
          let prefix = accessGroup.split(separator: ".").first, accessGroup.contains(".") else {
      throw FoodCaptureFailure("Unlock your iPhone and open HealthMaxx to reconnect sharing.")
    }
    return String(prefix)
  }

  private static func query() throws -> [String: Any] {
    guard let groupName = Bundle.main.object(forInfoDictionaryKey: "HealthMaxxCaptureKeychainGroup") as? String,
          groupName == "com.ellisnjie.healthmaxx.capture" else { throw FoodCaptureFailure("Rebuild HealthMaxx to enable food sharing.") }
    let accessGroup = try signedPrefix() + "." + groupName
    return [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
      kSecAttrAccount as String: "food-import", kSecAttrAccessGroup as String: accessGroup]
  }
  static func credential() throws -> FoodCaptureCredential? {
    var query = try query()
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else {
      throw FoodCaptureFailure("Unlock your iPhone and open HealthMaxx to enable sharing.")
    }
    return try JSONDecoder().decode(FoodCaptureCredential.self, from: data)
  }
  static func configure(_ credential: FoodCaptureCredential) throws {
    guard UUID(uuidString: credential.userId) != nil, UUID(uuidString: credential.deviceId) != nil, credential.deviceToken.count == 64,
          let url = URL(string: credential.url), url.scheme == "https", url.host != nil else {
      throw FoodCaptureFailure("Open HealthMaxx to reconnect food sharing.")
    }
    let query = try query()
    let values: [String: Any] = [kSecValueData as String: try JSONEncoder().encode(credential),
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    let status = SecItemUpdate(query as CFDictionary, values as CFDictionary)
    if status == errSecItemNotFound {
      var item = query
      values.forEach { item[$0] = $1 }
      guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
        throw FoodCaptureFailure("Food sharing needs matching app and extension signing permissions.")
      }
    } else if status != errSecSuccess { throw FoodCaptureFailure("Could not enable secure food sharing.") }
  }
  static func clearCredential() throws { SecItemDelete(try query() as CFDictionary) }

  private static func directory() throws -> URL {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
      throw FoodCaptureFailure("Shared storage is unavailable. Rebuild and re-sign HealthMaxx with its extensions.")
    }
    let folder = root.appendingPathComponent("FoodImports", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
      attributes: [.protectionKey: FileProtectionType.complete])
    return folder
  }
  private static func url(_ id: String, suffix: String) throws -> URL {
    guard UUID(uuidString: id) != nil else { throw FoodCaptureFailure("Invalid food capture.") }
    return try directory().appendingPathComponent("\(id).\(suffix)")
  }
  static func drafts(for userId: String) throws -> [FoodCaptureDraft] {
    try FileManager.default.contentsOfDirectory(at: directory(), includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "json" }.compactMap { file in
        guard let data = try? Data(contentsOf: file), let draft = try? JSONDecoder().decode(FoodCaptureDraft.self, from: data),
              draft.userId == userId, UUID(uuidString: draft.id) != nil else { return nil }
        return draft
      }.sorted { $0.id < $1.id }
  }
  static func save(description: String, jpeg: Data?) throws -> FoodCaptureDraft {
    guard let auth = try credential() else { throw FoodCaptureFailure("Open HealthMaxx and sign in before sending food.") }
    let description = description.trimmingCharacters(in: .whitespacesAndNewlines)
    guard description.utf16.count <= 4000, !description.isEmpty || jpeg != nil else {
      throw FoodCaptureFailure("Add a food description or photo.")
    }
    guard try drafts(for: auth.userId).count < 50 else {
      throw FoodCaptureFailure("Open HealthMaxx to send the food already waiting on this iPhone.")
    }
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.dateFormat = "yyyy-MM-dd"
    let draft = FoodCaptureDraft(id: UUID().uuidString, userId: auth.userId,
      date: formatter.string(from: Date()), description: description, hasImage: jpeg != nil)
    if let jpeg { try jpeg.write(to: url(draft.id, suffix: "jpg"), options: [.atomic, .completeFileProtection]) }
    do { try JSONEncoder().encode(draft).write(to: url(draft.id, suffix: "json"), options: [.atomic, .completeFileProtection]) }
    catch {
      if let imageURL = try? url(draft.id, suffix: "jpg") { try? FileManager.default.removeItem(at: imageURL) }
      throw error
    }
    return draft
  }
  static func discard(_ draft: FoodCaptureDraft) throws {
    try? FileManager.default.removeItem(at: url(draft.id, suffix: "json"))
    try? FileManager.default.removeItem(at: url(draft.id, suffix: "jpg"))
  }
  static func upload(_ draft: FoodCaptureDraft) async throws {
    guard let auth = try credential(), auth.userId == draft.userId,
          auth.expiresAt > Date().timeIntervalSince1970 * 1000 else {
      throw FoodCaptureFailure("Open HealthMaxx to reconnect. Your meal is saved on this iPhone.")
    }
    let manifestURL = try url(draft.id, suffix: "json")
    // The app and share/Shortcuts process may flush the same durable draft concurrently.
    // Only a successful acknowledgement removes its manifest, so absence means another sender finished.
    if !FileManager.default.fileExists(atPath: manifestURL.path) { return }
    var body: [String: Any] = ["id": draft.id, "date": draft.date,
      "description": draft.description, "deviceToken": auth.deviceToken]
    if draft.hasImage {
      do { body["imageBase64"] = try Data(contentsOf: url(draft.id, suffix: "jpg")).base64EncodedString() }
      catch {
        if !FileManager.default.fileExists(atPath: manifestURL.path) { return }
        throw error
      }
    }
    guard let endpoint = URL(string: auth.url + "/functions/v1/share-food") else {
      throw FoodCaptureFailure("Open HealthMaxx to reconnect food sharing.")
    }
    var request = URLRequest(url: endpoint, timeoutInterval: 15)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(auth.anonKey)", forHTTPHeaderField: "Authorization")
    request.setValue(auth.anonKey, forHTTPHeaderField: "apikey")
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    let (_, response) = try await URLSession.shared.data(for: request)
    guard let response = response as? HTTPURLResponse else { throw FoodCaptureFailure("Open HealthMaxx to finish sending this meal.") }
    if response.statusCode == 401 {
      // Preserve ownership but expire this grant so the app refreshes it on its next sync.
      if var current = try credential(), current.deviceToken == auth.deviceToken {
        current.expiresAt = 0
        try configure(current)
      }
      throw FoodCaptureFailure("Open HealthMaxx to reconnect. Your meal is saved on this iPhone.")
    }
    guard (200..<300).contains(response.statusCode) else {
      throw FoodCaptureFailure(response.statusCode == 429 ? "Import limit reached. Open HealthMaxx to retry later."
        : "Open HealthMaxx to finish sending this meal.")
    }
    try discard(draft)
  }

  static func jpeg(from file: URL) throws -> Data {
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil) else {
      throw FoodCaptureFailure("This file is not a supported photo.")
    }
    return try jpeg(from: source)
  }
  static func jpeg(from data: Data) throws -> Data {
    guard data.count <= 32_000_000, let source = CGImageSourceCreateWithData(data as CFData, nil) else {
      throw FoodCaptureFailure("Choose a smaller photo.")
    }
    return try jpeg(from: source)
  }
  private static func jpeg(from source: CGImageSource) throws -> Data {
    let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 1600]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw FoodCaptureFailure("Could not read this photo.")
    }
    let data = NSMutableData()
    guard let destination = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else {
      throw FoodCaptureFailure("Could not prepare this photo.")
    }
    // A new JPEG strips original GPS/EXIF metadata and bounds extension memory/network use.
    CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.75] as CFDictionary)
    guard CGImageDestinationFinalize(destination), data.length < 5_000_000 else {
      throw FoodCaptureFailure("Choose a smaller photo.")
    }
    return data as Data
  }
}
