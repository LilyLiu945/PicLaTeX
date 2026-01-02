# PicLaTeX

PicLaTeX is a Chrome extension that converts mathematical formulas in images into LaTeX code.  
It supports both printed and handwritten formulas, and also allows exporting rendered results as PNG.

---

## Features
- Convert formulas from screenshots into editable LaTeX.
- Support for both printed and handwritten math (via Pix2Text OCR).
- Preview formulas rendered with KaTeX.
- Copy LaTeX code directly to clipboard.
- Export rendered formulas as PNG images.

---

## Installation
### Chrome Web Store
*(Link will be added once the extension is published.)*

### Local Development
1. Clone or download this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the project folder.

---

## Technology
- Chrome Extensions Manifest V3  
- JavaScript (background scripts, content scripts, popup UI)  
- [KaTeX](https://katex.org/) for LaTeX rendering  
- [Pix2Text](https://github.com/lukas-blecher/LaTeX-OCR) for formula recognition  
- Cloudflare Worker for OCR API proxy

---

## License
This project is released under the MIT License.  
It includes [KaTeX](https://katex.org/) and [Pix2Text](https://github.com/lukas-blecher/LaTeX-OCR), both licensed under MIT.
