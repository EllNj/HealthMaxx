import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
  private let preview = UIImageView()
  private let note = UITextView()
  private let message = UILabel()
  private let send = UIButton(type: .system)
  private let cancel = UIButton(type: .system)
  private var jpeg: Data?
  private var savedDraft: FoodCaptureDraft?
  private var saving = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    let title = UILabel()
    title.text = "Send to HealthMaxx"
    title.font = .preferredFont(forTextStyle: .title2)
    title.adjustsFontForContentSizeCategory = true
    preview.contentMode = .scaleAspectFit
    preview.heightAnchor.constraint(equalToConstant: 180).isActive = true
    note.font = .preferredFont(forTextStyle: .body)
    note.adjustsFontForContentSizeCategory = true
    note.accessibilityLabel = "Optional food and portion note"
    note.backgroundColor = .secondarySystemBackground
    note.layer.cornerRadius = 10
    note.heightAnchor.constraint(equalToConstant: 80).isActive = true
    let caption = UILabel()
    caption.text = "Optional: food name, ingredients or portion size"
    caption.font = .preferredFont(forTextStyle: .caption1)
    caption.textColor = .secondaryLabel
    caption.numberOfLines = 0
    message.text = "Preparing your photo…"
    message.numberOfLines = 0
    message.font = .preferredFont(forTextStyle: .subheadline)
    message.adjustsFontForContentSizeCategory = true
    send.configuration = .filled()
    send.setTitle("Save for analysis", for: .normal)
    send.tintColor = UIColor(red: 0.075, green: 0.47, blue: 0.42, alpha: 1)
    send.isEnabled = false
    send.addTarget(self, action: #selector(submit), for: .touchUpInside)
    cancel.setTitle("Cancel", for: .normal)
    cancel.addTarget(self, action: #selector(close), for: .touchUpInside)
    let stack = UIStackView(arrangedSubviews: [title, preview, caption, note, message, send, cancel])
    stack.axis = .vertical
    stack.spacing = 14
    let scroll = UIScrollView()
    scroll.keyboardDismissMode = .interactive
    scroll.translatesAutoresizingMaskIntoConstraints = false
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(scroll)
    scroll.addSubview(stack)
    NSLayoutConstraint.activate([
      scroll.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
      scroll.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
      scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
      scroll.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
      stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 20),
      stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -20),
      stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 20),
      stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -20),
      stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -40),
    ])
    loadPhoto()
  }

  private func loadPhoto() {
    let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
    let images = providers.filter { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }
    guard images.count == 1, let provider = images.first else {
      message.text = "Share one food photo at a time."
      return
    }
    let type = provider.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .image) == true } ?? UTType.image.identifier
    provider.loadFileRepresentation(forTypeIdentifier: type) { [weak self] url, error in
      let result: Result<Data, Error>
      if let url { result = Result { try FoodCaptureStore.jpeg(from: url) } }
      else { result = .failure(error ?? FoodCaptureFailure("Could not read this photo. Try sharing it from Photos.")) }
      DispatchQueue.main.async {
        guard let self else { return }
        do {
          self.jpeg = try result.get()
          self.preview.image = self.jpeg.flatMap { UIImage(data: $0) }
          guard try FoodCaptureStore.credential() != nil else {
            throw FoodCaptureFailure("Open HealthMaxx and sign in once, then share this photo again.")
          }
          self.message.text = "The photo will wait for your review before nutrition counts toward your totals."
          self.send.isEnabled = true
        } catch { self.message.text = error.localizedDescription }
      }
    }
  }
  @objc private func submit() {
    guard !saving, let jpeg else { return }
    saving = true
    send.isEnabled = false
    cancel.isEnabled = false
    note.isEditable = false
    view.endEditing(true)
    message.text = "Saving your meal…"
    Task { @MainActor in
      do {
        // Keep one draft ID throughout retries; never create a second meal on another tap.
        if savedDraft == nil { savedDraft = try FoodCaptureStore.save(description: note.text, jpeg: jpeg) }
        if let draft = savedDraft {
          do {
            try await FoodCaptureStore.upload(draft)
            message.text = "Saved for analysis. Review the result in HealthMaxx."
          } catch {
            message.text = "Saved on this iPhone. Open HealthMaxx to finish sending when connected."
          }
        }
        send.isHidden = true
        cancel.setTitle("Done", for: .normal)
      } catch {
        message.text = error.localizedDescription
        send.isEnabled = true
        note.isEditable = true
      }
      saving = false
      cancel.isEnabled = true
      UIAccessibility.post(notification: .announcement, argument: message.text)
    }
  }
  @objc private func close() {
    guard !saving else { return }
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}
