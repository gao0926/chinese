// 用 macOS Vision 对图片做中文 OCR，按行输出（含归一化坐标），供 fetch-grade-lists 解析
// 用法：ocr <image.jpg> ...   输出 JSON 数组 [{file, lines:[{text, x, y, w, h}]}]
import Foundation
import Vision
import AppKit

struct Line: Codable { let text: String; let x: Double; let y: Double; let w: Double; let h: Double }
struct Page: Codable { let file: String; let lines: [Line] }

var pages: [Page] = []
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path),
        let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    FileHandle.standardError.write("cannot load \(path)\n".data(using: .utf8)!); continue
  }
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.recognitionLanguages = ["zh-Hans"]
  req.usesLanguageCorrection = false
  let handler = VNImageRequestHandler(cgImage: cg, options: [:])
  try! handler.perform([req])
  var lines: [Line] = []
  for obs in req.results ?? [] {
    guard let c = obs.topCandidates(1).first else { continue }
    let b = obs.boundingBox
    lines.append(Line(text: c.string, x: b.origin.x, y: 1 - b.origin.y - b.height, w: b.width, h: b.height))
  }
  lines.sort { $0.y < $1.y }
  pages.append(Page(file: path, lines: lines))
}
let enc = JSONEncoder(); enc.outputFormatting = [.prettyPrinted, .withoutEscapingSlashes]
print(String(data: try! enc.encode(pages), encoding: .utf8)!)
