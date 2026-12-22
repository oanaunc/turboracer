import AVFoundation
import UIKit
import WebKit

@main final class App: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        return true
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: scene)
        window?.rootViewController = GameController()
        window?.makeKeyAndVisible()
    }
}

/// Serves the bundled game to the web view. Nothing is fetched from the network.
final class Files: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.bundleURL.appendingPathComponent("release").standardizedFileURL
    private let queue = DispatchQueue(label: "files", qos: .userInitiated, attributes: .concurrent)
    private var live = Set<ObjectIdentifier>()
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json", "webp": "image/webp", "jpg": "image/jpeg", "png": "image/png", "woff2": "font/woff2", "woff": "font/woff", "m4a": "audio/mp4", "wav": "audio/wav", "glb": "model/gltf-binary", "txt": "text/plain; charset=utf-8"]
    func webView(_ v: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task), url = task.request.url!, name = url.path == "/" ? "index.html" : String(url.path.dropFirst())
        let file = root.appendingPathComponent(name).standardizedFileURL, range = task.request.value(forHTTPHeaderField: "Range")
        live.insert(id)
        queue.async { [self] in
            let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
            var head = ["Content-Type": types[file.pathExtension] ?? "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-cache"], code = data == nil ? 404 : 200, body = data ?? Data()
            if data != nil, let r = range?.replacingOccurrences(of: "bytes=", with: "").split(separator: "-", omittingEmptySubsequences: false), let a = r.first.flatMap({ Int($0) }), a < body.count {
                let b = min(r.count > 1 ? Int(r[1]) ?? body.count - 1 : body.count - 1, body.count - 1)
                if b >= a { head["Content-Range"] = "bytes \(a)-\(b)/\(body.count)"; body = body.subdata(in: a..<b + 1); code = 206 }
            }
            head["Content-Length"] = String(body.count)
            let reply = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1", headerFields: head)!
            DispatchQueue.main.async { [self] in
                guard live.remove(id) != nil else { return }
                task.didReceive(reply); task.didReceive(body); task.didFinish()
            }
        }
    }
    func webView(_ v: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task)) }
}

final class GameController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private var web: WKWebView!
    private let store = FestivalStore()
    private let soft = UIImpactFeedbackGenerator(style: .light), hard = UIImpactFeedbackGenerator(style: .heavy)
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override func viewDidLoad() {
        super.viewDidLoad()
        UIApplication.shared.isIdleTimerDisabled = true
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Files(), forURLScheme: "afterlight")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.add(self, name: "afterlight")
        // Players of version 1 keep their progress: hand its save to the game, which moves it over once.
        if let old = UserDefaults.standard.data(forKey: "afterlight.save.v1")?.base64EncodedString() {
            c.userContentController.addUserScript(WKUserScript(source: "try{localStorage.setItem('afterlight.save.v1',atob('\(old)'))}catch{}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: view.bounds, configuration: c)
        store.deliver = { [weak self] payload in
            self?.web.callAsyncJavaScript("window.afterlightStore?.(payload)", arguments: ["payload": payload], in: nil, in: .page, completionHandler: nil)
        }
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.039, green: 0.051, blue: 0.071, alpha: 1)
        view.backgroundColor = web.backgroundColor
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        #if DEBUG
        web.isInspectable = true
        #endif
        view.addSubview(web)
        var query = ""
        #if DEBUG
        query = ProcessInfo.processInfo.environment["AFTERLIGHT_QUERY"].map { "?" + $0 } ?? ""
        #endif
        web.load(URLRequest(url: URL(string: "afterlight://game/index.html" + query)!))
    }
    func webView(_ v: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == "afterlight" ? .allow : .cancel)
    }
    /// iOS may stop the page under memory pressure; bring the player back to the home screen rather than a blank view.
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { v.load(URLRequest(url: URL(string: "afterlight://game/index.html")!)) }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: Any] else { return }
        guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.host == "game" else { return }
        if let action = d["store"] as? String {
            Task { await store.handle(action, sku: d["sku"] as? String ?? "") }
            return
        }
        if let v = d["haptic"] as? Double { (v > 0.7 ? hard : soft).impactOccurred(intensity: v) }
        guard let s = d["open"] as? String, let url = URL(string: s) else { return }
        if url.scheme == "https", url.host == "oanarinaldi.com" { UIApplication.shared.open(url) }
        else if url.scheme == "afterlight", let text = try? String(contentsOf: Bundle.main.bundleURL.appendingPathComponent("release/credits.txt"), encoding: .utf8) {
            let page = UIViewController(), view = UITextView(); view.text = text; view.isEditable = false; view.font = .systemFont(ofSize: 13); page.view = view
            page.navigationItem.title = "Credits"; page.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) })
            present(UINavigationController(rootViewController: page), animated: true)
        }
    }
}
