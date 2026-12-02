const express = require('express');
const cors = require('cors');
require('dotenv').config();
const Groq = require('groq-sdk');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mongoose = require('mongoose');
const authRoutes = require('./routes/auth');
const Chat = require('./models/Chat');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Upload handling (Cloud/Serverless safe, with strict validation & cleanup)
const uploadDir = process.env.VERCEL ? '/tmp' : './uploads';
try {
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
} catch (e) {
  console.warn('Upload directory warning:', e.message);
}

const ALLOWED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff', '.heic',
  '.pdf', '.doc', '.docx', '.txt', '.rtf', '.md', '.csv', '.xlsx', '.xls', '.ods',
  '.pptx', '.ppt', '.odp', '.json', '.xml', '.yaml', '.yml', '.py', '.js', '.jsx',
  '.ts', '.tsx', '.html', '.css', '.sql', '.mp3', '.wav', '.m4a', '.mp4', '.mov',
  '.webm', '.ogg', '.flac'
]);

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dll', '.so', '.vbs', '.scr', '.com'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeName = path.basename(file.originalname || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return cb(new Error('Executable or unsafe file types are not permitted.'));
    }
    const mime = file.mimetype || '';
    const isAllowedMime =
      mime.startsWith('image/') ||
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      mime.startsWith('text/') ||
      mime === 'application/pdf' ||
      mime === 'application/json' ||
      mime.includes('spreadsheet') ||
      mime.includes('document') ||
      mime.includes('presentation') ||
      mime === 'application/octet-stream';

    if (ext && !ALLOWED_EXTENSIONS.has(ext) && !isAllowedMime) {
      return cb(new Error(`Unsupported file format (${ext}).`));
    }
    cb(null, true);
  }
});

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {
    console.warn('Temp file cleanup warning:', e.message);
  }
}

// MongoDB (disabled by default in cloud/serverless unless explicitly configured)
const DISABLE_MONGODB = process.env.DISABLE_MONGODB !== 'false';
if (!DISABLE_MONGODB && process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .catch(err => console.warn('MongoDB error:', err.message));
} else {
  console.log('MongoDB disabled');
}

// Groq AI Client (Multimodal Vision + Whisper STT + Reasoning)
let groq;
const groqKey = process.env.GROQ_API_KEY;
if (groqKey && groqKey.startsWith('gsk_')) {
  groq = new Groq({ apiKey: groqKey, timeout: 60000 });
  console.log('✅ Groq AI Multimodal Vision & Whisper Engine loaded');
} else {
  console.log('⚠️ Waiting for GROQ_API_KEY');
}

app.use('/api/auth', authRoutes);

// ==================== MULTIMODAL VOICE TRANSCRIPTION API (WHISPER) ====================
app.post('/api/voice/transcribe', upload.single('audio'), async (req, res) => {
  const filePath = req.file?.path;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No audio recording provided.' });
    }
    if (!groq) {
      return res.status(503).json({ error: 'AI voice engine not configured on server.' });
    }

    const requestedLang = (req.body?.language || '').trim();
    const technicalPrompt =
      'Transcribe clearly with accurate punctuation, spelling, and technical terminology ' +
      '(programming, APIs, math, medical, business). Supports English, Indian English, Tamil, Hindi, Telugu, Malayalam.';

    const models = ['whisper-large-v3', 'whisper-large-v3-turbo'];
    let result = null;
    let lastErr = null;

    for (const model of models) {
      try {
        const params = {
          file: fs.createReadStream(filePath),
          model,
          response_format: 'verbose_json',
          temperature: 0.0,
          prompt: technicalPrompt
        };
        if (requestedLang && requestedLang !== 'auto') {
          params.language = requestedLang.split('-')[0];
        }
        result = await groq.audio.transcriptions.create(params);
        if (result) break;
      } catch (err) {
        lastErr = err;
        console.warn(`Whisper model ${model} fallback:`, err.message);
      }
    }

    if (!result) {
      throw lastErr || new Error('Voice transcription failed');
    }

    res.json({
      text: (result.text || '').trim(),
      language: result.language || requestedLang || 'auto',
      duration: result.duration || null,
      segments: Array.isArray(result.segments)
        ? result.segments.map((s) => ({ start: s.start, end: s.end, text: s.text }))
        : []
    });
  } catch (error) {
    console.error('Voice transcription error:', error.message);
    res.status(500).json({ error: 'Failed to transcribe audio: ' + error.message });
  } finally {
    safeUnlink(filePath);
  }
});

// ==================== IMAGE GENERATION API ====================
app.get('/api/image/generate', (req, res) => {
  try {
    const { prompt, style = 'realistic', aspectRatio = '1:1', model = 'flux', seed } = req.query;
    if (!prompt) {
      return res.status(400).send('Prompt is required');
    }

    let width = 768;
    let height = 768;
    if (aspectRatio === '16:9') { width = 1024; height = 576; }
    else if (aspectRatio === '9:16') { width = 576; height = 1024; }
    else if (aspectRatio === '4:3') { width = 1024; height = 768; }
    else if (aspectRatio === '3:4') { width = 768; height = 1024; }

    const promptWithStyle = style && style !== 'none' ? `${prompt}, ${style} style, high quality, 8k resolution` : prompt;
    const finalSeed = seed || Math.floor(Math.random() * 2147483647);
    const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptWithStyle)}?width=${width}&height=${height}&seed=${finalSeed}&nologo=true&model=${encodeURIComponent(model || 'flux')}`;

    res.redirect(302, pollinationsUrl);
  } catch (err) {
    console.error('Image generate error:', err.message);
    res.status(500).send('Internal server error');
  }
});

// ==================== IMAGE EDITING API ====================
app.post('/api/image/edit', async (req, res) => {
  try {
    const { instruction, style = 'realistic', aspectRatio = '1:1', model = 'flux' } = req.body;
    if (!instruction) {
      return res.status(400).json({ error: 'Instruction is required' });
    }

    const seed = Date.now();
    const refinedPrompt = `${instruction}, ${style} style, detailed masterpiece, 8k`;
    const editedImageUrl = `/api/image/generate?prompt=${encodeURIComponent(refinedPrompt)}&style=${style}&aspectRatio=${aspectRatio}&model=${model}&seed=${seed}`;

    res.json({
      editedImageUrl,
      refinedPrompt
    });
  } catch (err) {
    console.error('Image edit error:', err.message);
    res.status(500).json({ error: 'Failed to edit image' });
  }
});

// Retry helper for transient API errors (429/5xx)
async function createGroqStreamWithRetry(params, maxAttempts = 2) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await groq.chat.completions.create(params);
    } catch (err) {
      lastError = err;
      const status = err?.status || err?.statusCode || 0;
      const retryable = status === 429 || status >= 500 || !status;
      if (!retryable || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  throw lastError;
}

function normalizeImageDataUrl(img) {
  if (!img) return null;
  if (img.src && typeof img.src === 'string' && img.src.startsWith('data:image/')) {
    return img.src;
  }
  if (img.base64 && typeof img.base64 === 'string') {
    if (img.base64.startsWith('data:image/')) return img.base64;
    const mime = img.mimeType && img.mimeType.startsWith('image/') ? img.mimeType : 'image/jpeg';
    return `data:${mime};base64,${img.base64}`;
  }
  return null;
}

// ==================== MULTIMODAL CHAT API (TEXT + VOICE + MULTI-IMAGE VISION) ====================
app.post('/api/chat', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) clientClosed = true;
  });

  try {
    const { message, history, fileContext, images, sessionImages } = req.body;
    const hasCurrentImages = Array.isArray(images) && images.length > 0;
    const hasContextImage = Boolean(fileContext?.base64 && fileContext?.mimeType?.startsWith('image/'));
    const hasPriorImages = Array.isArray(sessionImages) && sessionImages.length > 0;

    if (!message && !fileContext && !hasCurrentImages) {
      res.write(`data: ${JSON.stringify({ text: 'Please send a message or attach a file.' })}\n\n`);
      return res.end();
    }

    if (!groq) {
      res.write(`data: ${JSON.stringify({ text: 'Please add your GROQ_API_KEY to server/.env — get a free key at https://console.groq.com/keys' })}\n\n`);
      return res.end();
    }

    const systemPrompt = `You are lev ai, an advanced multimodal AI assistant with expert visual intelligence, multilingual understanding, and structured reasoning.

Core Capabilities & Behavior:
1. Visual Recognition & Deep Scene Understanding:
   - Identify all visible objects, animals, vehicles, UI elements, documents, charts, graphs, diagrams, handwritten/printed text, and background context.
   - Describe spatial and functional relationships between objects clearly.
   - Privacy rule: When people appear, describe visible facial expressions, posture, attire, or visual attributes objectively WITHOUT attempting to identify private individuals by name.
2. OCR, Tables, Equations & Technical Diagrams:
   - Extract visible text accurately while preserving original layout, headings, and lists.
   - Format extracted tables as clean Markdown tables.
   - Transcribe mathematical equations clearly (using LaTeX/clean notation) and solve/explain step by step when helpful.
   - For screenshots, UI mockups, flowcharts, and architecture diagrams, explain each component and its connections step by step.
3. Multiple Image Processing & Conversational Memory:
   - When multiple images are provided (or referenced from earlier in the conversation), label them clearly (Image #1, Image #2, etc.) and compare similarities, differences, counts, and changes side by side.
   - Maintain full continuity with prior voice transcriptions, documents, and images in the conversation without repeating unnecessary explanations.
4. Multilingual & Voice Awareness:
   - Understand and respond fluently in the user's language (English, Indian English, Tamil, Hindi, Telugu, Malayalam, etc.) and gracefully infer intent even if voice transcription has minor phonetic variations.
5. Structured & Clear Responses:
   - Provide concise yet thorough, well-structured Markdown answers, code blocks, and step-by-step explanations.
6. Image Generation:
   - When asked to create, draw, or generate an image, describe it vividly and provide the markdown image link:
     ![Image description](/api/image/generate?prompt=ENCODED_PROMPT&style=realistic)`;

    const messages = [{ role: 'system', content: systemPrompt }];

    // Add recent conversation history (bounded for performance & token efficiency)
    if (Array.isArray(history) && history.length > 0) {
      const recentHistory = history.slice(-20);
      for (const h of recentHistory) {
        if (h.role && h.parts && h.parts[0]) {
          messages.push({
            role: h.role === 'model' ? 'assistant' : 'user',
            content: String(h.parts[0].text || '').slice(0, 8000)
          });
        }
      }
    }

    // Gather up to 4 active + prior conversation images so follow-up questions remain visually grounded
    const visionItems = [];
    const seenUrls = new Set();

    const addVisionItem = (img, originLabel) => {
      if (visionItems.length >= 4) return;
      const url = normalizeImageDataUrl(img);
      if (!url || seenUrls.has(url)) return;
      seenUrls.add(url);
      visionItems.push({
        url,
        filename: img.filename || `Image ${visionItems.length + 1}`,
        originLabel
      });
    };

    if (hasCurrentImages) {
      images.slice(0, 4).forEach((img) => addVisionItem(img, 'newly attached'));
    }
    if (hasContextImage) {
      addVisionItem(fileContext, 'attached file');
    }
    // Include previously uploaded images from this session when asking follow-ups
    if (hasPriorImages && visionItems.length < 4) {
      sessionImages.slice(-3).forEach((img) => addVisionItem(img, 'from earlier in conversation'));
    }

    const usesVision = visionItems.length > 0;

    if (usesVision) {
      let promptText = (message || '').trim();
      if (fileContext && !fileContext.mimeType?.startsWith('image/') && fileContext.text) {
        promptText = `[Attached File: ${fileContext.filename}]\n${fileContext.text}\n\n${promptText}`;
      }
      if (!promptText) {
        promptText = visionItems.length > 1
          ? `Compare and analyze these ${visionItems.length} images side by side: describe key objects, text (OCR), similarities, differences, and overall context.`
          : 'Analyze this image in detail: identify all visible objects, scene layout, relationships, technical/diagram elements, and extract any visible text.';
      }

      const imageIndexLegend = visionItems
        .map((item, idx) => `- Image #${idx + 1} (${item.originLabel}: ${item.filename})`)
        .join('\n');

      const content = [
        {
          type: 'text',
          text: `${promptText}\n\n[Visual Context Attached (${visionItems.length}):\n${imageIndexLegend}]`
        }
      ];

      for (const item of visionItems) {
        content.push({ type: 'image_url', image_url: { url: item.url } });
      }

      messages.push({ role: 'user', content });
    } else {
      let userText = '';
      if (fileContext?.text) {
        userText = `[File: ${fileContext.filename}]\n${fileContext.text}\n\n`;
      }
      if (message) userText += message;
      messages.push({ role: 'user', content: userText });
    }

    // Primary multimodal model: qwen/qwen3.8-27b; text fallback if non-vision fails
    let stream;
    try {
      stream = await createGroqStreamWithRetry({
        model: 'qwen/qwen3.8-27b',
        messages,
        stream: true
      });
    } catch (primaryErr) {
      if (!usesVision) {
        console.warn('Primary model fallback to openai/gpt-oss-120b:', primaryErr.message);
        stream = await createGroqStreamWithRetry({
          model: 'openai/gpt-oss-120b',
          messages,
          stream: true
        }, 1);
      } else {
        throw primaryErr;
      }
    }

    let fullReply = '';
    for await (const chunk of stream) {
      if (clientClosed) break;
      const text = chunk.choices[0]?.delta?.content || '';
      if (text) {
        fullReply += text;
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }
    if (!res.writableEnded) res.end();

    if (!DISABLE_MONGODB && mongoose.connection.readyState === 1 && !clientClosed) {
      await new Chat({
        userId: req.body?.userId,
        message: message || '[Multimodal Input]',
        reply: fullReply
      }).save().catch(() => {});
    }
  } catch (error) {
    console.error('Chat error:', error.message);
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ text: `Error: ${error.message}` })}\n\n`);
      res.end();
    }
  }
});

// ==================== SECURE FILE & MEDIA UPLOAD API ====================
app.post('/api/upload', upload.single('file'), async (req, res) => {
  const filePath = req.file?.path;
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const mime = req.file.mimetype || '';
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    let extractedText = '';
    let base64Data = null;

    if (mime === 'application/pdf' || ext === '.pdf') {
      const pdf = await pdfParse(fs.readFileSync(filePath));
      extractedText = pdf.text || '';
    } else if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff', '.heic'].includes(ext)) {
      base64Data = fs.readFileSync(filePath).toString('base64');
      extractedText = '[Image uploaded for visual analysis]';
    } else if (
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      ['.mp3', '.wav', '.m4a', '.mp4', '.mov', '.webm', '.ogg', '.flac'].includes(ext)
    ) {
      if (groq) {
        try {
          const transcription = await groq.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: 'whisper-large-v3-turbo',
            response_format: 'verbose_json',
            temperature: 0.0
          });
          extractedText = `[Audio Transcript (${transcription.language || 'auto'})]:\n${transcription.text || ''}`;
        } catch (audioErr) {
          extractedText = `[Media file uploaded; transcription unavailable: ${audioErr.message}]`;
        }
      } else {
        extractedText = '[Media file uploaded]';
      }
    } else {
      extractedText = fs.readFileSync(filePath, 'utf8');
    }

    const maxChars = 12000;
    res.json({
      message: 'File processed successfully',
      filename: req.file.originalname,
      mimeType: mime,
      base64: base64Data,
      extractedText: extractedText.length > maxChars
        ? extractedText.substring(0, maxChars) + '\n...[truncated]'
        : extractedText
    });
  } catch (e) {
    console.error('Upload error:', e.message);
    res.status(500).json({ error: 'Failed to process file: ' + e.message });
  } finally {
    // Immediate cleanup of uploaded temp files for security & privacy
    safeUnlink(filePath);
  }
});

// Upload & Multer error handler
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'Invalid request' });
  }
  next();
});

module.exports = app;
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
}
