import Vision
import AppKit
// Keluaran per baris: nama<TAB>lebar<TAB>tinggi<TAB>x<TAB>y<TAB>w<TAB>h  (kotak wajah terbesar, piksel, origin kiri-atas)
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("\(path)\tERR"); continue }
  let W = CGFloat(cg.width), H = CGFloat(cg.height)
  let req = VNDetectFaceRectanglesRequest()
  try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
  let faces = (req.results ?? []).sorted { $0.boundingBox.width * $0.boundingBox.height > $1.boundingBox.width * $1.boundingBox.height }
  if let f = faces.first {
    let b = f.boundingBox
    print("\(path)\t\(Int(W))\t\(Int(H))\t\(Int(b.minX * W))\t\(Int((1 - b.maxY) * H))\t\(Int(b.width * W))\t\(Int(b.height * H))")
  } else { print("\(path)\t\(Int(W))\t\(Int(H))\tNOFACE") }
}
