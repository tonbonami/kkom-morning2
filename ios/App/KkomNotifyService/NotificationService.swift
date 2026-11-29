import Intents
import UserNotifications
import WidgetKit

// 원격 푸시를 가로채 '커뮤니케이션 알림'(상대 아바타 원형 + 이름 강조, 아이메시지 모양)으로 변환.
// 사진 위젯 알림이면 같은 흐름을 보존하면서 작은 사진 첨부와 위젯 새로고침을 더한다.
class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var bestAttempt: UNMutableNotificationContent?
    private var downloadTask: URLSessionDataTask?
    private var timeoutWork: DispatchWorkItem?
    private var finished = false

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
            contentHandler(request.content)
            return
        }
        bestAttempt = content

        guard request.content.userInfo["widgetPhoto"] as? String == "1" else {
            finishWithCommunication(content, request: request)
            return
        }

        WidgetCenter.shared.reloadTimelines(ofKind: "KkomPhotoWidget")
        guard let raw = request.content.userInfo["widgetPhotoUrl"] as? String,
              let url = URL(string: raw), url.scheme == "https" else {
            finishWithCommunication(content, request: request)
            return
        }

        // 왜: NSE 제한 시간 전체를 쓰지 않고 8초 뒤엔 사진 없이도 알림을 반드시 띄운다.
        let timeout = DispatchWorkItem { [weak self] in
            self?.downloadTask?.cancel()
            self?.finishWithCommunication(content, request: request)
        }
        timeoutWork = timeout
        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 8, execute: timeout)

        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 8
        downloadTask = URLSession(configuration: configuration).dataTask(with: url) { [weak self] data, response, _ in
            guard let self else { return }
            if let data,
               let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
               data.count <= 12 * 1024 * 1024,
               let attachment = self.makeAttachment(data: data) {
                content.attachments = [attachment]
            }
            self.finishWithCommunication(content, request: request)
        }
        downloadTask?.resume()
    }

    private func makeAttachment(data: Data) -> UNNotificationAttachment? {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("widget-photo-\(UUID().uuidString)", isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let file = directory.appendingPathComponent("photo.jpg")
            try data.write(to: file, options: .atomic)
            return try UNNotificationAttachment(identifier: "widget-photo", url: file)
        } catch {
            return nil
        }
    }

    private func finishWithCommunication(_ content: UNMutableNotificationContent,
                                         request: UNNotificationRequest) {
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.finished else { return }
            self.finished = true
            self.timeoutWork?.cancel()
            self.downloadTask?.cancel()

            let sender = (request.content.userInfo["sender"] as? String) ?? ""
            let avatarName = sender == "우댕" ? "woodang_avatar" : "kkomi_avatar"
            var image: INImage?
            if let url = Bundle.main.url(forResource: avatarName, withExtension: "png"),
               let data = try? Data(contentsOf: url) {
                image = INImage(imageData: data)
            }

            let handle = INPersonHandle(value: sender, type: .unknown)
            let person = INPerson(personHandle: handle, nameComponents: nil,
                                  displayName: sender.isEmpty ? nil : sender,
                                  image: image, contactIdentifier: nil, customIdentifier: nil)
            let intent = INSendMessageIntent(recipients: nil,
                                             outgoingMessageType: .outgoingMessageText,
                                             content: content.body,
                                             speakableGroupName: nil,
                                             conversationIdentifier: "kkom",
                                             serviceName: nil,
                                             sender: person,
                                             attachments: nil)
            intent.setImage(image, forParameterNamed: \.sender)
            let interaction = INInteraction(intent: intent, response: nil)
            interaction.direction = .incoming
            interaction.donate(completion: nil)

            let updated = (try? content.updating(from: intent)) ?? content
            if let delivered = updated.mutableCopy() as? UNMutableNotificationContent {
                // 커뮤니케이션 알림 변환 뒤에도 사진 첨부를 명시적으로 보존한다.
                delivered.attachments = content.attachments
                self.contentHandler?(delivered)
            } else {
                self.contentHandler?(updated)
            }
            self.contentHandler = nil
        }
    }

    override func serviceExtensionTimeWillExpire() {
        guard let content = bestAttempt else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.finished else { return }
            self.finished = true
            self.downloadTask?.cancel()
            self.contentHandler?(content)
            self.contentHandler = nil
        }
    }
}
