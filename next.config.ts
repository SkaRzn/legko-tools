import type { NextConfig } from 'next';
const config: NextConfig = {
  serverExternalPackages: ['tesseract.js', 'tesseract.js-core'],
  outputFileTracingIncludes: {
    '/api/compress': [
      './node_modules/ffmpeg-static/**/*',
      './scripts/pdf.mjs', './node_modules/mupdf/**/*', './node_modules/pdf-lib/**/*'
    ],
    '/api/process': [
      './node_modules/ffmpeg-static/**/*', './node_modules/7zip-bin/**/*',
      './scripts/pdf.mjs', './node_modules/mupdf/**/*', './node_modules/pdf-lib/**/*',
      './node_modules/tesseract.js/**/*', './node_modules/tesseract.js-core/**/*'
    ]
  }
};
export default config;
