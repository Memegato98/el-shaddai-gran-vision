#pragma once

#include <QImage>
#include <QPainter>
#include <QPixmap>
#include <QString>
#include <array>
#include <vector>

namespace elshaddai_qr {

// Compact self-contained QR Code (Byte mode, ECC-L, Versions 1..4, up to 78 bytes)
inline QPixmap generateQrPixmap(const QString &text, int pixelSize = 190) {
  const QByteArray bytes = text.toUtf8();
  const int len = bytes.size();

  struct VerSpec {
    int ver;
    int size;
    int dataCw;
    int eccCw;
    int alignPos;
  };
  static constexpr std::array<VerSpec, 4> kSpecs = {{
    {1, 21, 19, 7, 0},
    {2, 25, 34, 10, 18},
    {3, 29, 55, 15, 22},
    {4, 33, 80, 20, 26},
  }};

  const VerSpec *spec = nullptr;
  for (const auto &s : kSpecs) {
    if (len + 2 <= s.dataCw) {
      spec = &s;
      break;
    }
  }
  if (!spec) {
    QPixmap fallback(pixelSize, pixelSize);
    fallback.fill(Qt::white);
    return fallback;
  }

  // 1. Encode data codewords (Byte mode 0100)
  std::vector<uint8_t> bits;
  auto pushBits = [&](uint32_t val, int n) {
    for (int i = n - 1; i >= 0; --i) bits.push_back((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(static_cast<uint32_t>(len), 8);
  for (int i = 0; i < len; ++i) pushBits(static_cast<uint8_t>(bytes[i]), 8);
  const int maxBits = spec->dataCw * 8;
  for (int i = 0; i < 4 && static_cast<int>(bits.size()) < maxBits; ++i) bits.push_back(0);
  while (bits.size() % 8 != 0) bits.push_back(0);

  std::vector<uint8_t> data(spec->dataCw, 0);
  for (size_t i = 0; i < bits.size(); ++i) {
    if (bits[i]) data[i / 8] |= static_cast<uint8_t>(1 << (7 - (i % 8)));
  }
  const uint8_t pad[2] = {0xEC, 0x11};
  for (size_t i = bits.size() / 8; i < data.size(); ++i) {
    data[i] = pad[(i - bits.size() / 8) % 2];
  }

  // 2. Reed-Solomon ECC over GF(256), poly 0x11D
  auto gfMul = [](uint8_t a, uint8_t b) -> uint8_t {
    uint8_t r = 0;
    for (int i = 0; i < 8; ++i) {
      if (b & 1) r ^= a;
      bool hi = (a & 0x80) != 0;
      a <<= 1;
      if (hi) a ^= 0x1D;
      b >>= 1;
    }
    return r;
  };
  std::vector<uint8_t> gen(spec->eccCw + 1, 0);
  gen[0] = 1;
  uint8_t alpha = 1;
  for (int i = 0; i < spec->eccCw; ++i) {
    for (int j = i + 1; j >= 1; --j) {
      gen[j] = gen[j] ^ gfMul(gen[j - 1], alpha);
    }
    alpha = gfMul(alpha, 2);
  }
  std::vector<uint8_t> ecc(spec->eccCw, 0);
  for (uint8_t d : data) {
    uint8_t factor = d ^ ecc[0];
    for (int i = 0; i < spec->eccCw - 1; ++i) ecc[i] = ecc[i + 1];
    ecc[spec->eccCw - 1] = 0;
    for (int i = 0; i < spec->eccCw; ++i) {
      ecc[i] ^= gfMul(gen[i + 1], factor);
    }
  }

  std::vector<uint8_t> codewords = data;
  codewords.insert(codewords.end(), ecc.begin(), ecc.end());

  // 3. Build module matrix (-1 = empty, 0 = white, 1 = black)
  const int N = spec->size;
  std::vector<std::vector<int8_t>> mod(N, std::vector<int8_t>(N, -1));
  std::vector<std::vector<bool>> fn(N, std::vector<bool>(N, false));

  auto setFn = [&](int r, int c, int8_t val) {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      mod[r][c] = val;
      fn[r][c] = true;
    }
  };
  auto drawFinder = [&](int r0, int c0) {
    for (int dr = -1; dr <= 7; ++dr) {
      for (int dc = -1; dc <= 7; ++dc) {
        int r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        bool blk = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
                   (dr == 0 || dr == 6 || dc == 0 || dc == 6 ||
                    (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r, c, blk ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  if (spec->alignPos > 0) {
    int p = spec->alignPos;
    for (int dr = -2; dr <= 2; ++dr) {
      for (int dc = -2; dc <= 2; ++dc) {
        bool blk = (std::abs(dr) == 2 || std::abs(dc) == 2 || (dr == 0 && dc == 0));
        setFn(p + dr, p + dc, blk ? 1 : 0);
      }
    }
  }

  for (int i = 8; i < N - 8; ++i) {
    setFn(6, i, (i % 2 == 0) ? 1 : 0);
    setFn(i, 6, (i % 2 == 0) ? 1 : 0);
  }
  setFn(N - 8, 8, 1);

  // Reserve format info
  for (int i = 0; i < 9; ++i) {
    if (!fn[8][i]) setFn(8, i, 0);
    if (!fn[i][8]) setFn(i, 8, 0);
  }
  for (int i = 0; i < 8; ++i) {
    if (!fn[8][N - 1 - i]) setFn(8, N - 1 - i, 0);
    if (!fn[N - 1 - i][8]) setFn(N - 1 - i, 8, 0);
  }

  // 4. Place data + ecc bits with mask 0 ((r + c) % 2 == 0)
  int bitIdx = 0;
  int totalBits = static_cast<int>(codewords.size()) * 8;
  bool up = true;
  for (int col = N - 1; col >= 1; col -= 2) {
    if (col == 6) col--;
    for (int step = 0; step < N; ++step) {
      int r = up ? (N - 1 - step) : step;
      for (int dc = 0; dc < 2; ++dc) {
        int c = col - dc;
        if (fn[r][c]) continue;
        int bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx / 8] >> (7 - (bitIdx % 8))) & 1;
          ++bitIdx;
        }
        if ((r + c) % 2 == 0) bit ^= 1;
        mod[r][c] = static_cast<int8_t>(bit);
      }
    }
    up = !up;
  }

  // 5. Format info for ECC-L (01) + Mask 0 (000) -> 0b01000 -> BCH = 0x77C4 (masked 0x5412 -> 0x77C4)
  // Standard precomputed 15-bit format string for ECC-L, Mask 0: 111011111000100 (0x77C4)
  static constexpr uint16_t kFmtLMask0 = 0b111011111000100;
  for (int i = 0; i < 6; ++i) {
    int b = (kFmtLMask0 >> (14 - i)) & 1;
    mod[8][i] = b;
    mod[N - 1 - i][8] = b;
  }
  mod[8][7] = (kFmtLMask0 >> 8) & 1;
  mod[8][8] = (kFmtLMask0 >> 7) & 1;
  mod[7][8] = (kFmtLMask0 >> 6) & 1;
  mod[N - 7][8] = (kFmtLMask0 >> 8) & 1;
  for (int i = 0; i < 6; ++i) {
    int b = (kFmtLMask0 >> (5 - i)) & 1;
    mod[5 - i][8] = b;
    mod[8][N - 6 + i] = b;
  }

  // 6. Render to QPixmap with quiet zone of 2 modules
  const int quiet = 2;
  const int imgMods = N + quiet * 2;
  QImage img(imgMods, imgMods, QImage::Format_RGB32);
  img.fill(Qt::white);
  for (int r = 0; r < N; ++r) {
    for (int c = 0; c < N; ++c) {
      if (mod[r][c] == 1) {
        img.setPixel(c + quiet, r + quiet, qRgb(11, 19, 43));
      }
    }
  }
  return QPixmap::fromImage(img.scaled(pixelSize, pixelSize, Qt::KeepAspectRatio, Qt::FastTransformation));
}

} // namespace elshaddai_qr
