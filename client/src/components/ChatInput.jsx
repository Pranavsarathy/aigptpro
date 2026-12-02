import React, { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Mic, 
  Image as ImageIcon, 
  Paperclip, 
  Sparkles, 
  X,
  Layers
} from 'lucide-react';
import { compressImageFile, VoiceSessionManager } from '../utils/mediaUtils';

const ChatInput = ({ 
  onSendMessage, 
  onFileUpload, 
  onOpenStudio,
  attachedImages = [],
  onRemoveAttachedImage,
  onClearAttachedImages
}) => {
  const [message, setMessage] = useState('');
  const textareaRef = useRef(null);

  const [voiceStatus, setVoiceStatus] = useState('idle'); // 'idle' | 'listening' | 'transcribing'
  const isListening = voiceStatus === 'listening';
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  // Refs keep latest values accessible inside voice callbacks
  const attachedImagesRef = useRef(attachedImages);
  useEffect(() => {
    attachedImagesRef.current = attachedImages;
  }, [attachedImages]);

  const voiceManagerRef = useRef(null);

  useEffect(() => {
    return () => {
      voiceManagerRef.current?.cleanup();
    };
  }, []);

  const handleSend = () => {
    if (message.trim() || attachedImages.length > 0) {
      onSendMessage(message, attachedImages);
      setMessage('');
    }
  };

  const handleVoiceInput = (e) => {
    if (voiceManagerRef.current?.isActive) {
      voiceManagerRef.current.stop(false);
      return;
    }

    const manager = new VoiceSessionManager({
      onInterimText: (liveText) => {
        setMessage(liveText);
      },
      onFinalText: (finalText, detectedLang) => {
        setMessage(finalText);
        setTimeout(() => {
          onSendMessage(finalText, attachedImagesRef.current, { detectedLang });
          setMessage('');
        }, 250);
      },
      onStatusChange: (status) => {
        setVoiceStatus(status);
        if (status === 'transcribing') {
          setMessage((prev) => prev || 'Processing voice...');
        }
      },
      onError: (errMsg) => {
        setVoiceStatus('idle');
        alert(errMsg);
      }
    });

    voiceManagerRef.current = manager;
    manager.start();

    // If Shift+Click triggers continuous mode hint, keep clean without changing UI
    if (e?.shiftKey) {
      // Reserved hook if user uses continuous turn chaining via ChatPage
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handles Document, Audio/Media, or Multi-Image Upload with smart compression & validation
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    for (const rawFile of files) {
      if (rawFile.size > 25 * 1024 * 1024) {
        alert(`${rawFile.name} exceeds the 25 MB upload limit.`);
        continue;
      }

      try {
        const fileToUpload = rawFile.type?.startsWith('image/')
          ? await compressImageFile(rawFile)
          : rawFile;

        const formData = new FormData();
        formData.append('file', fileToUpload);

        setMessage(`Processing ${rawFile.name}...`);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 45000);

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
          signal: controller.signal
        });

        clearTimeout(timeoutId);
        const data = await response.json();

        if (response.ok) {
          if (onFileUpload) {
            onFileUpload(data.extractedText, rawFile.name, data.base64, data.mimeType || fileToUpload.type);
          }
          setMessage('');
        } else {
          alert(`Upload failed: ${data.error}`);
          setMessage('');
        }
      } catch (error) {
        console.error('Upload error:', error);
        alert(error.name === 'AbortError' ? 'Upload timed out. Please try a smaller file.' : 'Failed to connect to the server for upload.');
        setMessage('');
      }
    }

    e.target.value = '';
  };

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [message]);

  return (
    <div className="input-container">
      {/* Attached Media Tray (Multi-image preview) */}
      {attachedImages.length > 0 && (
        <div className="attached-media-tray">
          <div className="tray-label">
            <Layers size={13} color="#6366f1" />
            <span>{attachedImages.length} {attachedImages.length === 1 ? 'image' : 'images'} attached (Comparison & Vision enabled)</span>
            {onClearAttachedImages && attachedImages.length > 1 && (
              <button
                type="button"
                onClick={onClearAttachedImages}
                style={{
                  marginLeft: 'auto',
                  background: 'none',
                  border: 'none',
                  color: 'inherit',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  textDecoration: 'underline'
                }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="attached-thumbnails-list">
            {attachedImages.map((img, idx) => (
              <div key={idx} className="attached-thumbnail-item">
                <img 
                  src={img.src || (img.base64?.startsWith('data:') ? img.base64 : `data:${img.mimeType || 'image/jpeg'};base64,${img.base64}`)} 
                  alt={img.filename || `Image ${idx + 1}`} 
                />
                <span className="thumb-badge">#{idx + 1}</span>
                {onRemoveAttachedImage && (
                  <button 
                    type="button" 
                    className="remove-thumb-btn"
                    onClick={() => onRemoveAttachedImage(idx)}
                    title="Remove Image"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`input-box ${isListening ? 'listening' : ''}`}>
        {/* Hidden inputs */}
        <input 
          type="file" 
          ref={fileInputRef} 
          style={{ display: 'none' }} 
          accept=".pdf,.doc,.docx,.txt,.rtf,.md,.csv,.xlsx,.xls,.ods,.pptx,.ppt,.odp,.json,.xml,.yaml,.yml,.py,.js,.html,.css,.sql,.mp3,.wav,.m4a,.mp4,.mov,.webm,.ogg"
          onChange={handleFileUpload} 
        />
        <input 
          type="file" 
          ref={imageInputRef} 
          style={{ display: 'none' }} 
          accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tiff,.heic"
          multiple
          onChange={handleFileUpload} 
        />

        <button className="action-btn" title="Upload Document, Audio, or Spreadsheet" onClick={() => fileInputRef.current.click()}>
          <Paperclip size={20} />
        </button>
        <button className="action-btn" title="Upload Image(s) (OCR / Recognition / Compare)" onClick={() => imageInputRef.current.click()}>
          <ImageIcon size={20} />
        </button>
        {onOpenStudio && (
          <button className="action-btn studio-pill-btn" title="AI Image Studio (Generate & Edit)" onClick={onOpenStudio}>
            <Sparkles size={19} color="#a5b4fc" />
          </button>
        )}
        
        <textarea
          ref={textareaRef}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            voiceStatus === 'listening'
              ? 'Listening... speak in any language (click mic to finish)'
              : voiceStatus === 'transcribing'
              ? 'Transcribing speech...'
              : 'Message lev ai, generate images (/image ...), or ask questions about files...'
          }
          rows="1"
        />

        {message.trim() || attachedImages.length > 0 ? (
          <button className="action-btn send-btn" onClick={handleSend} title="Send Message">
            <Send size={18} />
          </button>
        ) : (
          <button 
            className={`action-btn ${isListening ? 'listening-btn' : ''}`} 
            onClick={handleVoiceInput} 
            title={isListening ? 'Stop Listening & Send' : 'Voice Input (English, Tamil, Hindi, Telugu, Malayalam & more)'}
          >
            <Mic size={20} color={isListening ? '#ef4444' : voiceStatus === 'transcribing' ? '#a5b4fc' : undefined} />
          </button>
        )}
      </div>
    </div>
  );
};

export default ChatInput;
